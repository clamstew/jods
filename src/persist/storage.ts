import { debug } from "../utils/debug";
import type {
  PersistStorage,
  PersistOptions,
  VersionedState,
  PersistOperation,
} from "./types";
import type { Store } from "../core/store";
import { applyLoadedData, keepWrites, type Early } from "./utils";

/**
 * Save state to storage with error handling
 */
export function saveStateToStorage<T>(
  storage: PersistStorage,
  key: string,
  state: VersionedState<T>,
  serialize: (state: VersionedState<T>) => string,
  handleError: (err: Error, op: PersistOperation) => void
): void {
  let serialized: string;
  try {
    serialized = serialize(state);
    debug.log("persist", `Saving data to key: ${key}`);
  } catch (err) {
    handleError(err as Error, "save");
    return;
  }

  try {
    const result = storage.setItem(key, serialized);
    if (result instanceof Promise) {
      result.catch((err: Error) => {
        handleError(err, "save");
      });
    }
  } catch (err) {
    handleError(err as Error, "save");
  }
}

/**
 * Put a stored value into the stores. Returns false when there was a value
 * but it could not be parsed, migrated or validated.
 */
export function loadStored<T>(
  stored: string | null | undefined,
  stores: Store<any>[],
  options: PersistOptions<T>,
  handleError: (err: Error, op: PersistOperation) => void,
  early?: Early // the app wrote while this was loading
): boolean {
  // clearPersisted() writes "" when the storage has no removeItem
  if (!stored) return true;
  try {
    let state: VersionedState<T> = (options.deserialize ?? JSON.parse)(stored);

    // Apply migration if version changed
    if (
      options.migrate &&
      options.version !== undefined &&
      state.version !== options.version
    ) {
      debug.log(
        "persist",
        `Migrating from version ${state.version} to ${options.version}`
      );
      state = options.migrate(state);
    }

    // Validate state if a validator is provided
    if (options.validate) {
      const result = options.validate(state);
      if (!(typeof result === "boolean" ? result : result.valid))
        throw new Error(
          (typeof result === "object" && result.message) || "Validation failed"
        );
    }

    applyLoadedData(early ? keepWrites(early, state, stores) : state, stores);
    return true;
  } catch (err) {
    handleError(err as Error, "load");
    return false;
  }
}

/**
 * Load data from storage asynchronously. Resolves to false when it failed.
 */
export async function loadDataAsync<T>(
  storage: PersistStorage,
  key: string,
  stores: Store<any>[],
  options: PersistOptions<T>,
  handleError: (err: Error, op: PersistOperation) => void
): Promise<boolean> {
  debug.log("persist", `Loading data from key: ${key} (async)`);
  let stored: string | null;
  try {
    stored = await storage.getItem(key);
  } catch (err) {
    handleError(err as Error, "load");
    return false;
  }
  return loadStored(stored, stores, options, handleError);
}

/**
 * Load data from storage synchronously. Returns false when it failed.
 */
export function loadDataSync<T>(
  storage: PersistStorage,
  key: string,
  stores: Store<any>[],
  options: PersistOptions<T>,
  handleError: (err: Error, op: PersistOperation) => void
): boolean {
  debug.log("persist", `Loading data from key: ${key} (sync)`);
  let stored: string | null;
  try {
    stored = storage.getItem(key) as string | null;
  } catch (err) {
    handleError(err as Error, "load");
    return false;
  }
  return loadStored(stored, stores, options, handleError);
}

interface Queue {
  busy?: Promise<void>; // the operation storage is working on
  next?: () => void | Promise<void>; // the latest save waiting for it
}
const queues = new WeakMap<object, Map<string, Queue>>();

function queueFor(storage: PersistStorage, key: string): Queue {
  let keys = queues.get(storage);
  if (!keys) queues.set(storage, (keys = new Map()));
  let queue = keys.get(key);
  if (!queue) keys.set(key, (queue = {}));
  return queue;
}

/** The save in flight for this key, if any. Settles when storage is quiet. */
export const pendingSave = (
  storage: PersistStorage,
  key: string
): Promise<void> | undefined => {
  const { busy } = queueFor(storage, key);
  return busy?.then(() => pendingSave(storage, key));
};

/** After this long, stop waiting for an operation that has not settled. */
const STUCK_MS = 30_000;

/** Mark the key busy until `work` settles, then start the waiting save. */
function track(queue: Queue, work: Promise<unknown>): void {
  const done = () => {
    const { next } = queue;
    queue.busy = queue.next = undefined;
    if (next) runSave(queue, next);
  };
  queue.busy = new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, STUCK_MS);
    const end = () => resolve(clearTimeout(timer));
    work.then(end, end);
  }).then(done);
}

function runSave(queue: Queue, save: () => void | Promise<void>): void {
  const work = save();
  if (work instanceof Promise) track(queue, work);
}

/**
 * Save now, or after the save in flight. Async storage may finish two saves in
 * any order, so only one runs at a time, and only the latest waits.
 * `save` must not throw or reject.
 */
export function enqueueSave(
  storage: PersistStorage,
  key: string,
  save: () => void | Promise<void>
): void {
  const queue = queueFor(storage, key);
  if (queue.busy) queue.next = save;
  else runSave(queue, save);
}

/** Run `fn` on a value now, or once its promise settles. */
function after<V, R>(value: V | Promise<V>, fn: (v: V) => R): R | Promise<R> {
  return value instanceof Promise
    ? (value.then(fn) as Promise<R>)
    : fn(value);
}

/** Where a value that could not be loaded is kept. */
const backupKey = (key: string) => key + ".backup";

/**
 * Copy the stored value to `<key>.backup` before it is replaced. An existing
 * backup is kept: it is the older one, and later failures may only hold what
 * was saved after the first. Throws when the stored value can't be read.
 */
export function backUp(
  storage: PersistStorage,
  key: string
): void | Promise<void> {
  return after(storage.getItem(key), (stored) => {
    if (stored)
      return after(storage.getItem(backupKey(key)), (old) => {
        if (!old) return storage.setItem(backupKey(key), stored);
      });
  }) as void | Promise<void>;
}

/**
 * Clears persisted state from storage, and the backup of a failed load
 */
export function clearPersisted(
  storage: PersistStorage,
  key: string = "jods"
): void | Promise<void> {
  debug.log("persist", `Clearing persisted data for key: ${key}`);

  // A save that lands after the delete would bring the data back
  const queue = queueFor(storage, key);
  if (queue.busy) {
    queue.next = undefined;
    return queue.busy.then(() => clearPersisted(storage, key));
  }

  const remove = (k: string) =>
    storage.removeItem ? storage.removeItem(k) : storage.setItem(k, "");

  // The backup can hold the same private data, so it goes too
  const cleared = remove(key);
  const clearBackup = (old: string | null) => {
    if (old) return remove(backupKey(key));
  };
  // A failed read may hide a backup, so remove it unseen. Storage that refuses
  // unknown keys fails again here, and then there is no backup.
  const removeUnseen = (): void | Promise<void> => {
    try {
      const removed = remove(backupKey(key));
      return removed instanceof Promise ? removed.catch(() => {}) : removed;
    } catch {
      // Same as above, for sync storage
    }
  };
  let old: string | null | undefined | Promise<string | null>;
  try {
    old = storage.getItem(backupKey(key));
  } catch {
    // Left undefined: unseen
  }
  const backup =
    old === undefined
      ? removeUnseen()
      : old instanceof Promise
        ? old.then(clearBackup, removeUnseen)
        : clearBackup(old);
  if (cleared instanceof Promise || backup instanceof Promise) {
    const work = Promise.all([cleared, backup]).then(() => {});
    track(queue, work);
    return work;
  }
}

/**
 * Gets persisted state from storage without applying it to a store
 */
export function getPersisted<T>(
  storage: PersistStorage,
  key: string = "jods"
): T | null | Promise<T | null> {
  debug.log("persist", `Getting persisted data for key: ${key}`);

  const result = storage.getItem(key);

  if (result instanceof Promise) {
    return result.then((value) => {
      if (!value) return null;
      try {
        return JSON.parse(value) as T;
      } catch {
        return null;
      }
    });
  } else {
    if (!result) return null;
    try {
      return JSON.parse(result) as T;
    } catch {
      return null;
    }
  }
}

/**
 * Checks if persistence is available for the given storage
 */
export function isPersistAvailable(
  storage: PersistStorage
): boolean | Promise<boolean> {
  const testKey = "jods-test-" + Math.random().toString(36).substring(2, 9);
  debug.log("persist", "Testing storage availability");

  try {
    // Try to write to storage
    const result = storage.setItem(testKey, "test");

    const cleanup = () => {
      try {
        if (storage.removeItem) {
          storage.removeItem(testKey);
        } else {
          storage.setItem(testKey, "");
        }
      } catch {
        // Ignore cleanup errors
      }
    };

    if (result instanceof Promise) {
      return result
        .then(() => {
          cleanup();
          debug.log("persist", "Async storage is available");
          return true;
        })
        .catch(() => {
          debug.log("persist", "Async storage is NOT available");
          return false;
        });
    } else {
      cleanup();
      debug.log("persist", "Sync storage is available");
      return true;
    }
  } catch {
    debug.log("persist", "Storage is NOT available");
    return false;
  }
}
