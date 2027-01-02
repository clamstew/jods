import { debug } from "../utils/debug";
import type { Store } from "../core/store";
import type { StoreState } from "../core/store/types";
import type { PersistOperation, PersistOptions, PersistStorage, VersionedState } from "./types";
import {
  defaultErrorHandler,
  checkFilter,
  createDebouncedSave,
  findLists,
  getCombinedState,
  same,
  setupSubscriptions,
  markStoresAsPersisted,
  unmarkStoresAsPersisted,
} from "./utils";
import { after, backUp, deferSave, enqueueSave, loadStored, onBack, pendingSave } from "./storage";

// Where the first store of a call last saved its data, and what all of them held when that stopped.
// They have seen what is stored there, unless the app changed them since, as after a logout.
const sources = new WeakMap<object, [key: string, storage: PersistStorage, state: any]>();

/**
 * Persists a JODS store's state to the given storage backend. On initialization,
 * it will load any existing state from storage into the store. Thereafter, it
 * will save the store's state to storage whenever the store changes (debounced
 * to limit frequency).
 *
 * @param storage - An object implementing the storage interface
 * @param storeOrStores - The store(s) to persist
 * @param options - Optional settings for key name, debounce interval, etc.
 * @returns A function to stop persistence or a Promise resolving to such a function
 */
export function persist<T extends StoreState>(
  storage: PersistStorage,
  store: Store<T>,
  options?: PersistOptions<T>
): (() => void) | Promise<() => void>;

export function persist<T extends Record<string, any>>(
  storage: PersistStorage,
  stores: Store<any>[],
  options?: PersistOptions<T>
): (() => void) | Promise<() => void>;

export function persist<T extends Record<string, any>>(
  storage: PersistStorage,
  storeOrStores: Store<any> | Store<any>[],
  options: PersistOptions<T> = {}
): (() => void) | Promise<() => void> {
  debug.log("persist", "Initializing persistence");

  // Normalize options with defaults
  const key = options.key ?? "jods";
  // In the console once, not at each save: a full storage stays full
  const told = new Set<PersistOperation>();
  const handleError =
    options.onError ??
    ((err: Error, op: PersistOperation) => {
      if (!told.has(op)) defaultErrorHandler(err, op);
      told.add(op);
    });

  // Convert single store to array for consistent handling
  const stores = Array.isArray(storeOrStores) ? storeOrStores : [storeOrStores];

  // Each persist entry takes its arguments in its own order. Saving nothing, or
  // under another key, would go unnoticed. Only a real mix-up throws: on a server the
  // storage can be missing, or an empty object (`localStorage` in Node 25).
  if (
    typeof storage === "string" ||
    ((storage as any)?.subscribe && !storage.getItem) ||
    !stores.every((store) => store?.subscribe) ||
    typeof options === "string"
  )
    throw TypeError(
      "Use persist(storage, store, { key }). jods/persist/local takes (store, key)"
    );

  checkFilter(options, stores);

  // Mark stores as being persisted
  markStoresAsPersisted(stores, key, storage);

  // A computed can fail until the data is there. Then nothing is compared.
  const current = () => {
    try {
      return getCombinedState<Record<string, any>>(stores);
    } catch {
      return undefined;
    }
  };

  let failed = false; // the stored value is there but could not be loaded
  const from = sources.get(stores[0]) || [];
  let seen = from[0] === key && from[1] === storage && same(from[2], current());
  let loaded: string | null | undefined; // stored value, until the first save
  let last: string | null | undefined; // what was stored when this page last looked
  let base: Record<string, any> | undefined; // and the state of the stores then

  // Only the app's own writes may replace what is stored.
  const target = {
    setItem(k: string, value: string): void | Promise<void> {
      const same = value === loaded;
      loaded = undefined;
      // Another tab may have saved since: don't put the old value back
      if (same) return;
      const state = current();
      let wrote: any; // wrote: this save stored the value
      const write = () => {
        failed = false;
        return after(storage.setItem(k, value), () => {
          last = value;
          base = state;
          wrote = 1;
        });
      };
      const report = (err: unknown) => handleError(err as Error, "save");
      // A throw from onSave is not a failed save: the value is already stored
      const told = () => {
        try {
          options.onSave?.();
        } catch (err) {
          console.error(err);
        }
      };
      enqueueSave(storage, k, () => {
        wrote = 0;
        try {
          const saved = failed ? backUp(storage, k) : undefined;
          // During an outage nothing can be backed up. A store that has seen the
          // data saves anyway, so that a fallback storage can keep its writes.
          const work =
            saved instanceof Promise
              ? saved.then(write, seen ? write : undefined)
              : write();
          if (work instanceof Promise)
            return work.then(() => {
              if (wrote) told();
            }, report);
        } catch (err) {
          report(err);
        }
        if (wrote) told();
      });
    },
  } as PersistStorage;

  // Create debounced save function
  const scheduleSave = createDebouncedSave(
    target,
    key,
    options,
    handleError,
    stores
  );

  // Create cleanup function
  let unsubscribes: Array<() => void> = [];
  const cleanup = (): void => {
    if (stopped) return;
    debug.log("persist", `Cleaning up persistence for key: ${key}`);

    // Save a waiting write now, so it is neither lost nor saved after the
    // app has moved on, for example to clearPersisted() on logout.
    stopped = 1;
    scheduleSave.flush(1);
    // The look may still be reading. A clear before that save must cancel it.
    // Only a save that is still pending needs a cancel. Keep earlier ones.
    if (scheduleSave.p)
      releaseDrop = deferSave(storage, key, () => {
        scheduleSave.h = false;
        scheduleSave.p = false;
        scheduleSave.flush();
      });

    // Unsubscribe all listeners
    unsubscribes.forEach((unsubscribe) => unsubscribe());
    unsubscribes = [];

    // Remove persistence markers from stores
    unmarkStoresAsPersisted(stores);
    if (!failed) sources.set(stores[0] || stores, [key, storage, current()]);
  };

  let lists: WeakSet<object> | undefined; // the lists in it when an async load began

  // Puts what is stored into the stores. Writes that are not saved are kept: `early`
  const take = (stored: string | null, was?: string | null | false) => {
    const now = base && current();
    const early = now && !same(base, now) && { before: base, now, lists };
    if (stored) failed = !loadStored(stored, stores, options, handleError, early, was);
    // Not when this page saved while it read: that save does not have what is taken here
    loaded = last === was ? stored : null;
    last = stored;
    base = current();
    lists = undefined;
    return early;
  };

  // The page came back through the Back button. Another page may have saved.
  // `was` is from before the read: this page can change and save something meanwhile.
  let stopped = 0; // stopped: dispose ran. A save after that must not undo a clear
  let releaseDrop: (() => void) | undefined; // releaseDrop: forget this instance's cancel once the deferred save ends
  const readKey = (miss: string | null | undefined) => {
    try {
      const got = storage.getItem(key);
      return (got as any)?.catch?.((err: Error) => (handleError(err, "load"), miss)) ?? got;
    } catch (err) {
      handleError(err as Error, "load");
      return miss;
    }
  };
  const look = (was = !failed && last): void | Promise<void> =>
    after(readKey(null), (stored) => {
      // dispose empties the listeners before an async read finishes. Still take a late save
      // when a write is waiting, or that write would put the old keys back.
      if (stored && stored !== was && (unsubscribes[0] || scheduleSave.p))
        take(stored, was);
    });
  const finish = () => {
    (scheduleSave.k as any).c();
    scheduleSave.h = false;
    // Only a waiting write is saved. Saving the store again would put it
    // back after dispose, and after clearPersisted() on logout.
    if (!scheduleSave.p) return scheduleSave.flush(stopped);
    if (!stopped) {
      scheduleSave(current() as any);
      return scheduleSave.flush();
    }
    // A save after dispose lands, unless a key that was stored got cleared
    return after(readKey(last), (stored) => {
      // clearPersisted() may have cancelled this save while the read was in flight
      if (!scheduleSave.p) {
        scheduleSave.flush();
        releaseDrop?.();
        return;
      }
      if (!last || stored) {
        scheduleSave(current() as any);
        scheduleSave.flush(1);
      } else {
        scheduleSave.p = false;
        scheduleSave.flush();
      }
      releaseDrop?.();
    });
  };

  const start = (stored: string | null): (() => void) => {
    const early = take(stored);
    seen &&= !stored; // a value that is there is never replaced without a backup

    // If loadOnlyMode is true, don't subscribe to changes
    if (!options.loadOnlyMode) {
      let starting = true;
      unsubscribes = setupSubscriptions(stores, (state) => {
        // Subscribing runs this once. With nothing loaded that would save the
        // store's defaults, over data this tab has not seen, so wait for a write.
        if (!starting || early || (stored && !failed))
          scheduleSave(state as VersionedState<T>);
      });
      starting = false;
      // By way of the subscription, the store holds `look` as long as it exists
      if (globalThis.WeakRef)
        unsubscribes.push(
          onBack(
            (scheduleSave.k = (end) => {
              scheduleSave.h = true;
              if (!end) scheduleSave.a?.(true);
              return after(look(), () => {
                if (end) return finish();
              });
            })
          )
        );
      debug.log("persist", `Set up subscriptions for ${stores.length} store(s)`);
    }

    return cleanup;
  };
  const unreadable = (err: unknown): (() => void) => {
    failed = true;
    handleError(err as Error, "load");
    return start(null);
  };

  // Async storage loads later; the returned promise resolves to the cleanup
  let stored: string | null | Promise<string | null>;
  try {
    stored = storage.getItem(key);
    // A save from before a remount may still be on its way
    const saving = stored instanceof Promise && pendingSave(storage, key);
    if (saving) {
      (stored as Promise<unknown>).catch(() => {}); // read again below
      stored = saving.then(() => storage.getItem(key));
    }
  } catch (err) {
    return unreadable(err);
  }
  if (!(stored instanceof Promise)) return start(stored);
  base = current();
  if (base) lists = findLists(stores);
  return stored.then(start, unreadable);
}
