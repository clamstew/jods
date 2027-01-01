/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */
// Shared by `jods/persist/local`, `jods/persist/session` and `jods/persist/indexeddb`.
// Serializes with `JSON.stringify(store)`, so `computed()` getters drop out without
// importing `json()`.

/** Options of `persist()`. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export interface WebPersistOptions<T = any> {
  /** Default: "jods" */
  key?: string;
  /** Wait before a save, 100 by default. A page that closes saves at once. */
  debounceMs?: number;
  /** Save only these top-level keys. */
  include?: string[];
  /** Do not save these top-level keys. */
  exclude?: string[];
  version?: string | number;
  /** Gets what another version saved. Without it, that is not loaded. */
  migrate?: (stored: any) => any;
  /**
   * A save failed, for example because the storage is full, or `migrate` threw. The
   * store keeps its values, and the next change tries again. Without it, the first
   * error goes to the console. Not called when the browser blocks the storage.
   * In `session` and `indexeddb` also when what is stored is cut off.
   */
  onError?: (error: any) => void;
  /**
   * A save worked. Use it to take away a warning that `onError` showed. Write
   * to another store: writing to the saved store would save forever.
   */
  onSave?: () => void;
}

// bad: unsafe prototype key
export function bad(k: string): boolean {
  return k == "__proto__" || k == "constructor" || k == "prototype";
}

// shape: 2 for a list, true (== 1) for an object, falsy for null and primitives
export const shape = (d: any): any => (Array.isArray(d) ? 2 : d && typeof d == "object");

// t: live target, d: stored data, exact: drop t's keys that d does not have,
// but not functions, which are never saved: methods and computed().
// List items match by position only, so an old item must not lend its keys to a new one.
// src/persist/local.ts has its own copy of merge(); apply changes to both.
export function merge(
  t: any,
  d: any,
  exact?: boolean,
  drop?: (k: string) => boolean | undefined
): void {
  const raw = t[Symbol.for("jods.n")]?.o || t; // raw: nested proxy target; jods.cv marks a computed
  for (const k in exact && raw)
    if (!(k in d || drop?.(k) || typeof raw[k] == "function")) delete t[k];
  for (const k in d) {
    try {
      if (bad(k) || drop?.(k) || raw[k]?.[Symbol.for("jods.cv")]) continue;
      const c = t[k]; // c: current live value
      const v = d[k]; // v: stored value
      const type = shape(v);
      if (type && type == shape(c)) merge(c, v, exact || type > 1);
      else t[k] = v;
    } catch {
      /* skip read-only computed() keys */
    }
  }
  if (shape(d) > 1) t.length = d.length;
}
