import { debug } from "../utils/debug";
import type {
  PersistStorage,
  PersistOptions,
  VersionedState,
  PersistOperation,
} from "./types";
import type { Store } from "../core/store";
import {
  applyLoadedData,
  clonePersistedValue,
  keepWrites,
  same,
  type Early,
} from "./utils";

/**
 * Put a stored value into the stores. Returns false when there was a value
 * but it could not be parsed, migrated or validated.
 */
export function loadStored<T>(
  stored: string | null | undefined,
  stores: Store<any>[],
  options: PersistOptions<T>,
  handleError: (err: Error, op: PersistOperation) => void,
  early?: Early | false, // the app wrote while this was loading
  was?: string | null | false // stored when this page last looked: take only what changed since
): boolean {
  // clearPersisted() writes "" when the storage has no removeItem
  if (!stored) return true;
  const read = (text: string): VersionedState<T> => {
    let state: VersionedState<T> = (options.deserialize ?? JSON.parse)(text);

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
    return clonePersistedValue(state); // deserialize() may return a shared object
  };
  try {
    let state: any = read(stored);

    // Validate state if a validator is provided
    if (options.validate) {
      const result = options.validate(state);
      if (!(typeof result === "boolean" ? result : result.valid))
        throw Error(
          (result as { message?: string }).message || "Validation failed"
        );
    }

    const old: any = was && read(was);
    for (const k in old)
      if (!(k in state)) stores.forEach((store: any) => delete store[k]);
      else if (same(old[k], state[k])) delete state[k];
    applyLoadedData(
      early ? keepWrites(early, state, stores) : state,
      stores,
      options.version !== undefined,
      old
    );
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
  try {
    const stored = await storage.getItem(key);
    return loadStored(stored, stores, options, handleError);
  } catch (err) {
    handleError(err as Error, "load");
    return false;
  }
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
  try {
    const stored = storage.getItem(key) as string | null;
    return loadStored(stored, stores, options, handleError);
  } catch (err) {
    handleError(err as Error, "load");
    return false;
  }
}

interface Queue {
  busy?: Promise<void>; // the operation storage is working on
  next?: () => void | Promise<void>; // the latest save waiting for it
  drop?: Set<() => void>; // drop: cancel callbacks for saves deferred until after stop
}
const queues = new WeakMap<object, Map<string, Queue>>();

function queueFor(storage: PersistStorage, key: string): Queue {
  let keys = queues.get(storage);
  if (!keys) queues.set(storage, (keys = new Map()));
  let queue = keys.get(key);
  if (!queue) keys.set(key, (queue = {}));
  return queue;
}

/** Remember a save that stop() left waiting, so a clear can cancel it. */
export const deferSave = (
  storage: PersistStorage,
  key: string,
  drop: () => void // drop: cancel this deferred save
): (() => void) => {
  const queue = queueFor(storage, key);
  (queue.drop ??= new Set()).add(drop);
  return () => {
    queue.drop?.delete(drop);
  };
};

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

/**
 * Calls `look` when the page comes back through the Back button. Holds it weakly:
 * the page's listener must not keep a store in memory.
 */
export function onBack(look: (end?: boolean) => void): () => void {
  const ref = new WeakRef(look);
  let later: any; // later: second look, in case the next page saved after pageshow
  const stopLook = () => {
    clearTimeout(later);
    later = 0;
  };
  // The save path calls look(true) when the page leaves, and that ends the wait
  (look as any).c = stopLook; // c: cancel
  const back = (event: any) => {
    if (event.persisted) {
      ref.deref()?.();
      stopLook();
      later = setTimeout(() => (stopLook(), ref.deref()?.(true)), 200);
    }
  };
  globalThis.addEventListener?.("pageshow", back);
  return () => {
    stopLook();
    globalThis.removeEventListener?.("pageshow", back);
  };
}

/** Run `fn` on a value now, or once its promise settles. */
export function after<V, R>(value: V | Promise<V>, fn: (v: V) => R): R | Promise<R> {
  return value instanceof Promise
    ? (value.then(fn) as Promise<R>)
    : fn(value);
}

/** Where a value that could not be loaded is kept. */
const backupKey = (key: string) => key + ".backup";

/**
 * Copy the stored value to `<key>.backup` before it is replaced. The first
 * backup is kept: later failures may only hold what was saved after it. Or months
 * of work, so the latest one goes to `<key>.backup2`. Throws when the stored value
 * can't be read.
 */
export function backUp(
  storage: PersistStorage,
  key: string
): void | Promise<void> {
  return after(storage.getItem(key), (stored) => {
    if (stored)
      return after(storage.getItem(backupKey(key)), (old) => {
        if (old !== stored)
          return storage.setItem(backupKey(key) + (old ? 2 : ""), stored);
      });
  }) as void | Promise<void>;
}

const remove = (storage: PersistStorage, key: string): void | Promise<void> =>
  storage.removeItem ? storage.removeItem(key) : storage.setItem(key, "");

/**
 * Clears persisted state from storage, and the backups of failed loads
 */
export function clearPersisted(
  storage: PersistStorage,
  key: string = "jods"
): void | Promise<void> {
  debug.log("persist", `Clearing persisted data for key: ${key}`);

  // A save that lands after the delete would bring the data back
  const queue = queueFor(storage, key);
  const drops = queue.drop; // drops: deferred saves still waiting on this key
  queue.drop = undefined;
  drops?.forEach((drop) => drop());
  if (queue.busy) {
    queue.next = undefined;
    return queue.busy.then(() => clearPersisted(storage, key));
  }

  // The backups can hold the same private data, so they go too
  const backup = backupKey(key);
  const works = [remove(storage, key), ...[backup, backup + 2].map((k) => clearBackup(storage, k))];
  if (works.some((work) => work instanceof Promise)) {
    const work = Promise.all(works).then(() => {});
    track(queue, work);
    return work;
  }
}

/** What `fn` gives, or `failed` when it throws or rejects. */
const attempt = (fn: () => any, failed: () => any): any => {
  try {
    const out = fn();
    return out instanceof Promise ? out.catch(failed) : out;
  } catch {
    return failed();
  }
};

// A failed read may hide a backup, so it is removed unseen. Storage that refuses
// unknown keys fails again there, and then there is no backup.
const clearBackup = (storage: PersistStorage, key: string): void | Promise<void> =>
  after(
    attempt(() => storage.getItem(key), () => attempt),
    (old: unknown) =>
      old === attempt
        ? attempt(() => remove(storage, key), () => {})
        : old && remove(storage, key)
  ) as void | Promise<void>;

/**
 * Gets persisted state from storage without applying it to a store
 */
export function getPersisted<T>(
  storage: PersistStorage,
  key: string = "jods"
): T | null | Promise<T | null> {
  debug.log("persist", `Getting persisted data for key: ${key}`);

  return after(storage.getItem(key), (value) => {
    try {
      return value ? (JSON.parse(value) as T) : null;
    } catch {
      return null;
    }
  });
}

/**
 * Checks if persistence is available for the given storage
 */
export function isPersistAvailable(
  storage: PersistStorage
): boolean | Promise<boolean> {
  const testKey = "jods-test-" + Math.random().toString(36).slice(2, 9);
  debug.log("persist", "Testing storage availability");

  try {
    const works = after(storage.setItem(testKey, "test"), () => {
      debug.log("persist", "Storage is available");
      try {
        remove(storage, testKey);
      } catch {
        // Ignore cleanup errors
      }
      return true;
    });
    return works instanceof Promise ? works.catch(() => false) : works;
  } catch {
    debug.log("persist", "Storage is NOT available");
    return false;
  }
}
