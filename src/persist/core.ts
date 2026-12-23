import { debug } from "../utils/debug";
import type { Store } from "../core/store";
import type { StoreState } from "../core/store/types";
import type { PersistOptions, PersistStorage, VersionedState } from "./types";
import {
  defaultErrorHandler,
  createDebouncedSave,
  getCombinedState,
  same,
  setupSubscriptions,
  markStoresAsPersisted,
  unmarkStoresAsPersisted,
} from "./utils";
import { backUp, loadStored } from "./storage";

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
  const handleError = options.onError ?? defaultErrorHandler;

  // Convert single store to array for consistent handling
  const stores = Array.isArray(storeOrStores) ? storeOrStores : [storeOrStores];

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
      if (!failed) return write();
      const saved = backUp(storage, k);
      // During an outage nothing can be backed up. A store that has seen the data
      // saves anyway, so that a fallback storage can keep its writes.
      return saved instanceof Promise
        ? saved.then(write, seen ? write : undefined)
        : write();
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

    // Clean up any pending saves
    // Accessing private properties like saveTimer is not ideal. Consider refactoring createDebouncedSave to return a cleanup method.
    const debouncedSaveInstance = scheduleSave as any;
    if (debouncedSaveInstance.saveTimer) {
      clearTimeout(debouncedSaveInstance.saveTimer);
      debouncedSaveInstance.saveTimer = null;
    }

    // Unsubscribe all listeners
    unsubscribes.forEach((unsubscribe) => unsubscribe());
    unsubscribes = [];

    // Remove persistence markers from stores
    unmarkStoresAsPersisted(stores);
  };

  // A computed can fail until the data is there. Then nothing is compared.
  const current = () => {
    try {
      return getCombinedState<object>(stores);
    } catch {
      return undefined;
    }
  };
  let before: object | undefined; // state when an async load began

  const start = (stored: string | null): (() => void) => {
    // Writes made while loading must be saved, even with nothing stored
    const early = !!before && !same(before, current());
    failed ||= !loadStored(stored, stores, options, handleError);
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
  } catch (err) {
    return unreadable(err);
  }
  if (!(stored instanceof Promise)) return start(stored);
  before = current();
  return stored.then(start, unreadable);
}
