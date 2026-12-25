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
export function merge(
  t: any,
  d: any,
  exact?: boolean,
  drop?: (k: string) => boolean | undefined
): void {
  const raw = t.__raw || t; // raw: nested proxy target; jods.cv marks a computed
  for (const k in exact && raw)
    if (!(k in d) && typeof raw[k] != "function") delete t[k];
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

export function persistWebStorage<T extends object>(
  kind: "localStorage" | "sessionStorage", // kind: Web Storage global name
  store: T,
  keyOrOptions?: string | WebPersistOptions<T>,
  maybeOptions?: WebPersistOptions<T>
): () => void {
  const o: WebPersistOptions<T> = maybeOptions || Object(keyOrOptions); // o: persist options
  const key = typeof keyOrOptions == "string" ? keyOrOptions : o.key || "jods";

  const g: any = globalThis;
  let s: Storage | undefined; // s: localStorage or sessionStorage
  try {
    s = g[kind];
  } catch {
    /* blocked storage */
  }
  if (!s) return () => {};

  const ver = o.version; // ver: schema version
  const drop = (k: string): boolean | undefined =>
    (o.include && !o.include.includes(k)) ||
    o.exclude?.includes(k) ||
    (ver != undefined && k == "version"); // drop: skip top-level key

  let say = o.onError || console.error; // say: tells the app about an error, or the console once
  let lost: string | null = null; // lost: stored value that could not be loaded
  try {
    lost = s.getItem(key);
    let data: any = JSON.parse(lost!); // data: parsed snapshot
    if (shape(data) == 1) {
      if (ver != undefined && data.version !== ver)
        data = o.migrate ? o.migrate(data) : (lost = null); // no migrate: start fresh
      if (shape(data) == 1) {
        merge(store, data, false, drop);
        lost = null;
      }
    }
  } catch (err) {
    say(err); // cut off, or `migrate` threw
  }

  const save = (): void => {
    try {
      const snap = JSON.parse(JSON.stringify(store)); // snap: JSON snapshot
      for (const k in snap) {
        if (drop(k)) delete snap[k];
      }
      snap.version = ver ?? snap.version;
      if (lost) {
        const bak = key + ".backup"; // bak: backup key, never overwritten
        if (!s!.getItem(bak)) s!.setItem(bak, lost);
        lost = null;
      }
      s!.setItem(key, JSON.stringify(snap));
    } catch (err) {
      say?.(err);
      say = o.onError!; // the console only once
    }
  };

  let timer: ReturnType<typeof setTimeout> | 0 = 0; // timer: pending debounce handle
  const ms = o.debounceMs ?? 100; // ms: save delay
  // leave: save early when the page closes, or when it is hidden: a phone can end
  // a hidden page without "pagehide"
  const leave = (call: string): void => {
    g[call]?.("pagehide", flush);
    g[call]?.("visibilitychange", flush);
  };
  // flush: save a waiting write now
  const flush = (): void => {
    clearTimeout(timer);
    leave("removeEventListener");
    if (timer) {
      timer = 0;
      save();
    }
  };
  // unsub: store unsubscribe
  const unsub = (
    store as T & {
      subscribe: (
        fn: () => void,
        options?: { skipInitialCall?: boolean }
      ) => () => void;
    }
  ).subscribe(
    () => {
      if (!ms) return save();
      clearTimeout(timer);
      timer = setTimeout(flush, ms);
      leave("addEventListener");
    },
    { skipInitialCall: true }
  );

  return () => {
    unsub();
    flush();
  };
}
