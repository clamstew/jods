import { debug } from "../utils/debug";
import type { Store } from "../core/store";
import type { StoreState } from "../core/store/types";
import type { PersistOperation, PersistOptions, PersistStorage, VersionedState } from "./types";
import {
  defaultErrorHandler,
  createDebouncedSave,
  findLists,
  getCombinedState,
  same,
  setupSubscriptions,
  markStoresAsPersisted,
  unmarkStoresAsPersisted,
} from "./utils";
import { backUp, enqueueSave, loadStored, pendingSave } from "./storage";

// Where a store last loaded its data from. It has seen what is stored there.
const sources = new WeakMap<object, { key: string; storage: PersistStorage }>();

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
    throw new TypeError(
      "Use persist(storage, store, { key }). jods/persist/local takes (store, key)"
    );

  // Mark stores as being persisted
  markStoresAsPersisted(stores, key, storage);

  let failed = false; // the stored value is there but could not be loaded
  let seen = stores.every((store) => {
    const from = sources.get(store);
    return from?.key === key && from.storage === storage;
  });
  let loaded: string | null | undefined; // stored value, until the first save

  // Only the app's own writes may replace what is stored.
  const target = {
    setItem(k: string, value: string): void | Promise<void> {
      const same = value === loaded;
      loaded = undefined;
      // Another tab may have saved since: don't put the old value back
      if (same) return;
      const write = () => {
        failed = false;
        return storage.setItem(k, value);
      };
      const report = (err: unknown) => handleError(err as Error, "save");
      enqueueSave(storage, k, () => {
        try {
          const saved = failed ? backUp(storage, k) : undefined;
          // During an outage nothing can be backed up. A store that has seen the
          // data saves anyway, so that a fallback storage can keep its writes.
          const work =
            saved instanceof Promise
              ? saved.then(write, seen ? write : undefined)
              : write();
          if (work instanceof Promise) return work.catch(report);
        } catch (err) {
          report(err);
        }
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
    debug.log("persist", `Cleaning up persistence for key: ${key}`);

    // Save a waiting write now, so it is neither lost nor saved after the
    // app has moved on, for example to clearPersisted() on logout.
    scheduleSave.flush();

    // Unsubscribe all listeners
    unsubscribes.forEach((unsubscribe) => unsubscribe());
    unsubscribes = [];

    // Remove persistence markers from stores
    unmarkStoresAsPersisted(stores);
  };

  // A computed can fail until the data is there. Then nothing is compared.
  const current = () => {
    try {
      return getCombinedState<Record<string, any>>(stores);
    } catch {
      return undefined;
    }
  };
  let before: Record<string, any> | undefined; // state when an async load began
  let lists: WeakSet<object>; // and the lists in it

  const start = (stored: string | null): (() => void) => {
    // Writes made while loading are kept, and must be saved
    const now = before && current();
    const early = now && !same(before, now) ? { before, now, lists } : undefined;
    failed ||= !loadStored(stored, stores, options, handleError, early);
    loaded = stored;
    seen &&= !stored; // a value that is there is never replaced without a backup
    if (!failed)
      stores.forEach((store) => sources.set(store, { key, storage }));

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
  before = current();
  if (before) lists = findLists(stores);
  return stored.then(start, unreadable);
}
