/**
 * Saving a store, one storage entry per top-level key.
 *
 * Only the keys that changed are written, so two tabs that edit different
 * keys do not overwrite each other, and a big list is not rewritten when
 * a small setting changes. What could not be read is never written over:
 * a broken or unknown entry makes persist() throw (or call onError) and
 * that key is left alone until the app decides what to do.
 */
import { listen, as, json, raw, nodeFor, RAW, Computed } from "./core.ts";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  readonly length: number;
  key(index: number): string | null;
}

export interface PersistOptions {
  /** Where to save. Default: localStorage. */
  storage?: StorageLike;
  /** Save only these top-level keys. */
  only?: string[];
  /** Milliseconds to wait after a write before saving. 0 saves at once. Default 100. */
  debounce?: number;
  /** Bump when the shape of the data changes. */
  version?: number | string;
  /** Turn data saved under another version into the current shape. */
  migrate?: (data: Record<string, unknown>, from: number | string | undefined) => Record<string, unknown>;
  /** Called instead of throwing when an entry cannot be read or written. */
  onError?: (error: Error, key: string | undefined) => void;
}

export interface Persist {
  /** Top-level keys that were found broken and are not being saved. */
  readonly blocked: string[];
  /** Save now. */
  flush(): void;
  /** Save, then stop. */
  stop(): void;
}

function fail(msg: string): never {
  throw new Error("[jods] " + msg);
}
const isObj = (x: any) => x !== null && typeof x === "object";

/** Load a store from storage, then keep it saved. Either order: persist(store, key) or persist(storage, store). */
export function persist(a: object, b?: string | object, c?: PersistOptions): Persist {
  // 3.x called persist(storage, store, { key }). Accept it, so a habit is not a bug.
  let s: any = a;
  let name: unknown = b;
  let options: PersistOptions = c || {};
  if (isObj(a) && (a as any)[RAW] === undefined && isObj(b) && (b as any)[RAW] !== undefined) {
    s = b;
    options = { storage: a as StorageLike, ...(c || {}) };
    name = (c as any)?.key;
  } else if (isObj(b)) {
    options = b as PersistOptions;
    name = (b as any).key;
  }
  const root = isObj(s) ? nodeFor(s) : undefined;
  if (!root || root.root !== root)
    fail('persist(store, "key"): the first argument must be a store made by store().');
  if (typeof name !== "string" || !name)
    fail('persist(store, "key"): give the storage key as a string, for example persist(store, "todos").');
  const storage = options.storage || (globalThis as any).localStorage;
  if (!storage || typeof storage.getItem !== "function")
    fail("persist: no storage. Pass { storage } with getItem, setItem, removeItem, length and key().");
  const prefix = name + ":";
  const meta = name;
  const top = raw(s);
  const wanted = (k: string) => !options.only || options.only.includes(k);
  const blocked = new Set<string>();
  const problem = (e: unknown, key?: string) => {
    const err = e instanceof Error ? e : new Error(String(e));
    if (key !== undefined) blocked.add(key);
    if (options.onError) options.onError(err, key);
    else throw err;
  };

  /* ---------------- load ---------------- */
  const read = (): Record<string, unknown> | null => {
    const found: Record<string, unknown> = {};
    let any = false;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k !== null && k.startsWith(prefix)) keys.push(k.slice(prefix.length));
    }
    for (const k of keys) {
      if (!wanted(k)) continue;
      try {
        const text = storage.getItem(prefix + k);
        if (text === null) continue;
        found[k] = JSON.parse(text);
        any = true;
      } catch (e) {
        problem(new Error(`[jods] persist: could not read "${prefix + k}", so it will not be saved over. ${(e as Error).message}`), k);
      }
    }
    return any ? found : null;
  };
  let data = read();
  if (data) {
    let saved: number | string | undefined;
    try {
      const m = storage.getItem(meta);
      saved = m === null ? undefined : JSON.parse(m).version;
    } catch (e) {
      problem(new Error(`[jods] persist: could not read "${meta}". ${(e as Error).message}`));
    }
    if (saved !== options.version) {
      if (options.migrate) data = options.migrate(data, saved);
      else {
        for (const k of Object.keys(data)) blocked.add(k);
        problem(new Error(`[jods] persist: "${name}" was saved as version ${saved}, this is version ${options.version}. Pass migrate(data, from) to convert it. Nothing was loaded and nothing will be saved over.`));
        data = null;
      }
    }
  }
  if (data) {
    const loaded = data;
    as("load", () => {
      for (const k of Object.keys(loaded)) if (!(top[k] instanceof Computed)) s[k] = loaded[k];
    });
  }

  /* ---------------- save ---------------- */
  const dirty = new Set<object>(); // objects written since the last save
  const dirtyKeys = new Set<string>();
  let timer: any;
  const within = (v: any, depth: number): boolean => {
    if (!isObj(v) || depth > 200) return false;
    if (dirty.has(v)) return true;
    for (const k of Object.keys(v)) if (within(v[k], depth + 1)) return true;
    return false;
  };
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    // Find which top-level keys hold an object that was written.
    if (dirty.size) for (const k of Object.keys(top)) if (!dirtyKeys.has(k) && within(top[k], 0)) dirtyKeys.add(k);
    dirty.clear();
    for (const k of [...dirtyKeys]) {
      if (!wanted(k) || blocked.has(k) || top[k] instanceof Computed) {
        dirtyKeys.delete(k);
        continue;
      }
      try {
        if (k in top) storage.setItem(prefix + k, JSON.stringify(json(top[k])));
        else storage.removeItem(prefix + k);
        dirtyKeys.delete(k); // a key that failed stays dirty and is tried again
      } catch (e) {
        if (options.onError) options.onError(e as Error, k);
        else throw e;
      }
    }
    try {
      if (storage.getItem(meta) === null) storage.setItem(meta, JSON.stringify({ version: options.version }));
    } catch (e) {
      if (options.onError) options.onError(e as Error, undefined);
    }
  };
  const stopListen = listen(s, (ops) => {
    let any = false;
    for (const op of ops) {
      if (op.origin === "load") continue;
      any = true;
      if (op.node === root && typeof op.key === "string") dirtyKeys.add(op.key);
      else dirty.add(op.node.raw);
    }
    if (!any) return;
    if (options.debounce === 0) flush();
    else if (timer === undefined) timer = setTimeout(flush, options.debounce ?? 100);
  });

  /* ---------------- other tabs ---------------- */
  const onStorage = (e: any) => {
    if (e.storageArea && e.storageArea !== storage) return;
    if (typeof e.key !== "string" || !e.key.startsWith(prefix)) return;
    const k = e.key.slice(prefix.length);
    if (!wanted(k) || blocked.has(k) || dirtyKeys.has(k) || top[k] instanceof Computed) return;
    try {
      const v = e.newValue === null ? undefined : JSON.parse(e.newValue);
      as("load", () => {
        if (v === undefined) delete s[k];
        else s[k] = v;
      });
    } catch (err) {
      if (options.onError) options.onError(err as Error, k);
    }
  };
  const w: any = (globalThis as any).window;
  if (w && typeof w.addEventListener === "function") {
    w.addEventListener("storage", onStorage);
    w.addEventListener("pagehide", flush);
  }
  return {
    get blocked() {
      return [...blocked];
    },
    flush,
    stop() {
      flush();
      stopListen();
      if (w && typeof w.removeEventListener === "function") {
        w.removeEventListener("storage", onStorage);
        w.removeEventListener("pagehide", flush);
      }
    },
  };
}
