/**
 * Lean `localStorage` persistence (`jods/persist/local`).
 * Store-first API; SSR and blocked storage return a no-op unsubscribe.
 *
 * Open tabs share a key. A save keeps every top-level key that another tab
 * changed and this tab did not, and puts those into the store. When both changed
 * a key, the last save wins. localStorage has no lock, so of two saves in the same
 * millisecond one can still be lost. sessionStorage belongs to one tab, so none of this
 * is in web-storage.ts: `jods/persist/session` would pay for it. The load, backup
 * and pagehide rules are the same there, so a fix here may be needed there too.
 */
import { merge, shape, type WebPersistOptions } from "./web-storage";

export type { WebPersistOptions };

const text = JSON.stringify;
// parse: the value in `raw`, or without it a copy of `value` as JSON keeps it
const parse = (raw?: string | null, value?: unknown): any => {
  try {
    return JSON.parse(raw || text(value));
  } catch {
    /* nothing stored, cut off, or a value that JSON cannot write */
  }
};

export function persist<T extends object>(
  store: T,
  options?: WebPersistOptions<T>
): () => void;
export function persist<T extends object>(
  store: T,
  key: string,
  options?: WebPersistOptions<T>
): () => void;
export function persist(
  store: any,
  keyOrOptions?: string | WebPersistOptions,
  maybeOptions?: WebPersistOptions
): () => void {
  const o: WebPersistOptions = maybeOptions || Object(keyOrOptions); // o: persist options
  const key = typeof keyOrOptions == "string" ? keyOrOptions : o.key || "jods";

  const g: any = globalThis;
  const { version: ver, debounceMs: ms = 100 } = o; // ver: schema version, ms: save delay
  const drop = (k: string): boolean | undefined =>
    o.include?.includes(k) === false ||
    o.exclude?.includes(k) ||
    (ver != undefined && k == "version"); // drop: skip top-level key

  // read: a copy of the store's values that are saved, or undefined when JSON cannot write one
  const read = () => {
    const data = parse("", store);
    for (const k in data) if (drop(k)) delete data[k];
    return data;
  };

  let s: Storage | undefined; // s: localStorage
  let base: any = { ...read() }; // base: the store's values that are saved, or came from storage
  let seen: any; // seen: what was stored when this tab last looked
  let lost: string | null | undefined; // lost: stored value that could not be loaded
  let busy: boolean | undefined; // busy: stored values are going into the store

  // Takes what other tabs changed, then saves what this tab changed. The first call
  // loads. With an event it only takes, and a waiting change keeps its own timer:
  // if every tab saved on an event, they would all save at once and lose changes.
  const save = (event?: any): void => {
    if ((event?.key ?? key) != key) return;
    try {
      s = localStorage;
      const first = !seen;
      let now = read(); // now: the store's values
      let out: any = s.getItem(key); // out: what is stored, later what is written
      let dirty: boolean | undefined; // dirty: this tab has something to save
      const kept: any = { __proto__: null }; // kept: `base` of the keys this tab changed
      // When `now` is missing this throws, or `base` is empty too
      for (const k in { ...base, ...now })
        if (text(now[k]) != text(base[k])) {
          dirty = !event;
          kept[k] = base[k];
        }

      if (first) {
        lost = out;
        seen = {};
      }
      out = parse(out);
      // Saved by another version of the app: load it with migrate, or start fresh
      if (shape(out) == 1 && ver != undefined && out.version !== ver)
        out = first && (o.migrate ? o.migrate(out) : (lost = null));
      if (shape(out) == 1) {
        if (first) lost = null;
      }
      // That version, cleared or cut off. It stays until this tab changes
      // something, and then this tab's values replace it.
      else out = seen = {};

      busy = true;
      for (const k in { ...now, ...out }) {
        try {
          if (!(k in kept || drop(k)) && text(out[k]) != text(seen[k])) {
            seen[k] = parse("", out[k]); // a copy, because the store may change `out[k]`
            if (k in out) merge(store, { [k]: out[k] }, first ? 0 : 3);
            else delete store[k];
          }
        } catch {
          /* a subscriber threw */
        }
      }
      busy = false;

      now = read();
      // Before the write below, which can fail: a change that is not saved stays one
      base = { ...now, ...kept };
      if (dirty) {
        if (lost) {
          // A backup is never overwritten
          if (!s.getItem(key + ".backup")) s.setItem(key + ".backup", lost);
          lost = null;
        }
        s.setItem(key, (out = text({ ...now, version: ver ?? now.version })));
        seen = parse(out);
        base = now;
      }
    } catch {
      /* blocked storage, a full one, or a migrate that throws */
    }
  };

  let timer: ReturnType<typeof setTimeout> | 0 | undefined; // timer: pending debounce handle
  // flush: save a waiting write now
  const flush = (): void => {
    g.removeEventListener?.("pagehide", flush);
    clearTimeout(timer);
    if (timer) {
      timer = 0;
      save();
    }
  };
  // unsub: store unsubscribe
  const unsub = store.subscribe(
    () => {
      // What subscribers write now follows from the other tab's values. Saving it
      // could start an endless exchange, as with `updatedAt = Date.now()`.
      if (busy) return;
      if (!ms) return save();
      clearTimeout(timer);
      timer = setTimeout(flush, ms);
      // The page may close before the timer fires
      g.addEventListener?.("pagehide", flush);
    },
    { skipInitialCall: true }
  );

  save();
  if (s) {
    // Other tabs get "storage". A page that comes back through the Back button
    // missed those events, so it looks again on "pageshow".
    g.addEventListener?.("storage", save);
    g.addEventListener?.("pageshow", save);
  } else unsub();
  return () => {
    g.removeEventListener?.("storage", save);
    g.removeEventListener?.("pageshow", save);
    unsub();
    flush();
  };
}
