/**
 * Shared persist helpers for `jods/persist/local`, `jods/persist/session`,
 * and `jods/persist/indexeddb`. Serializes with `JSON.stringify(store)` so
 * `computed()` getters drop out without importing `json()`.
 */

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export interface WebPersistOptions<T = any> {
  key?: string;
  debounceMs?: number;
  include?: string[];
  exclude?: string[];
  version?: string | number;
  migrate?: (stored: any) => any;
}

const cv = /*#__PURE__*/ Symbol.for("jods.cv"); // cv: computed

// bad: unsafe prototype key
export function bad(k: string): boolean {
  return k == "__proto__" || k == "constructor" || k == "prototype";
}

const rec = (d: any) => d && typeof d == "object" && !Array.isArray(d); // rec: is a plain record

// t: live target, d: stored data
export function merge(t: any, d: any, drop?: (k: string) => boolean | undefined): void {
  for (const k in d) {
    if (!bad(k) && !drop?.(k)) put(t, k, d[k]);
  }
  if (Array.isArray(d) && Array.isArray(t)) t.length = d.length;
}

function put(t: any, k: string | number, v: any): void {
  try {
    if ((t.__raw || t)[k]?.[cv]) return; // __raw: nested proxy target
    const c = t[k]; // c: current live value
    if (
      v &&
      typeof v == "object" &&
      c &&
      typeof c == "object" &&
      Array.isArray(v) == Array.isArray(c)
    ) {
      merge(c, v);
    } else {
      t[k] = v;
    }
  } catch {
    /* skip read-only computed() keys */
  }
}

export function persistWebStorage<T extends object>(
  kind: "localStorage" | "sessionStorage", // kind: Web Storage global name
  store: T,
  keyOrOptions?: string | WebPersistOptions<T>,
  maybeOptions?: WebPersistOptions<T>
): () => void {
  const o: WebPersistOptions<T> =
    typeof keyOrOptions == "string" ? maybeOptions || {} : keyOrOptions || {}; // o: persist options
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
    (ver !== undefined && k == "version"); // drop: skip top-level key

  let lost: string | null = null; // lost: stored value that could not be loaded
  try {
    const raw = (lost = s.getItem(key)); // raw: stored JSON string
    if (raw) {
      let data: any = JSON.parse(raw); // data: parsed snapshot
      if (rec(data)) {
        if (ver !== undefined && data.version !== ver)
          data = o.migrate ? o.migrate(data) : (lost = null); // no migrate: start fresh
        if (rec(data)) {
          merge(store, data, drop);
          lost = null;
        }
      }
    }
  } catch {
    /* ignore missing, blocked, or corrupt storage */
  }

  const save = (): void => {
    try {
      const snap = JSON.parse(JSON.stringify(store)); // snap: JSON snapshot
      for (const k in snap) {
        if (bad(k) || drop(k)) delete snap[k];
      }
      if (ver !== undefined) snap.version = ver;
      if (lost) {
        const bak = key + ".backup"; // bak: backup key, never overwritten
        if (!s!.getItem(bak)) s!.setItem(bak, lost);
        lost = null;
      }
      s!.setItem(key, JSON.stringify(snap));
    } catch {
      /* quota / serialization errors */
    }
  };

  let timer: ReturnType<typeof setTimeout> | 0 = 0; // timer: pending debounce handle
  const ms = o.debounceMs ?? 100; // ms: save delay
  // flush: save a waiting write now
  const flush = (): void => {
    clearTimeout(timer);
    g.removeEventListener?.("pagehide", flush);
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
      // The page may close before the timer fires
      g.addEventListener?.("pagehide", flush);
    },
    { skipInitialCall: true }
  );

  return () => {
    unsub();
    flush();
  };
}
