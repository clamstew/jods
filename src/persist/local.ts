/**
 * Lean `localStorage` persistence (`jods/persist/local`).
 * Store-first API; SSR and blocked storage return a no-op unsubscribe.
 *
 * Open tabs share a key. A save keeps every top-level key that another tab
 * changed and this tab did not, and puts those into the store. When both changed
 * a key, the last save wins. localStorage has no lock, so of two saves in the same
 * millisecond one can still be lost. sessionStorage belongs to one tab, so none of this
 * is in web-storage.ts: `jods/persist/session` would pay for it. The rest is the
 * same there, so a fix here may be needed there too.
 */
import { bad, merge, shape, type WebPersistOptions } from "./web-storage";

export type { WebPersistOptions };

const text = JSON.stringify;
const parse = (raw: any): any => {
  try {
    return JSON.parse(raw);
  } catch {
    /* cut off */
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
  let s: Storage | undefined; // s: localStorage
  try {
    s = localStorage;
  } catch {
    /* blocked storage */
  }
  if (!s) return () => {};

  const ver = o.version; // ver: schema version
  const drop = (k: string): boolean | undefined =>
    bad(k) ||
    o.include?.includes(k) === false ||
    o.exclude?.includes(k) ||
    (ver != undefined && k == "version"); // drop: skip top-level key

  let seen: any; // seen: what was stored when this tab last looked
  let lost: string | null | undefined; // lost: stored value that could not be loaded
  try {
    lost = s.getItem(key);
    seen = parse(lost);
    let data = parse(lost); // data: parsed snapshot
    if (shape(data) == 1) {
      if (ver != undefined && data.version !== ver)
        data = o.migrate ? o.migrate(data) : (lost = null); // no migrate: start fresh
      if (shape(data) == 1) {
        merge(store, data, false, drop);
        lost = null;
      }
    }
  } catch {
    /* ignore missing or blocked storage, and a migrate that throws */
  }

  const read = () => parse(text(store));
  let base: any; // base: the store's values that are saved, or came from storage
  let busy: boolean | undefined; // busy: another tab's values are going into the store
  const save = (): void => {
    // What subscribers write now follows from the other tab's values. Saving it
    // could start an endless exchange, as with `updatedAt = Date.now()`.
    if (busy) return;
    try {
      const mine = read(); // mine: the store's values now
      let out = parse(s!.getItem(key)); // out: what will be stored
      let dirty: boolean | undefined; // dirty: this tab changed something
      let theirs: boolean | undefined; // theirs: only the other tab changed something
      // Cleared, cut off, or saved by another version of the app. That stays
      // until this tab changes something, and then this tab's values replace it.
      if (shape(out) != 1 || (ver ?? out.version) !== out.version) out = seen = {};
      busy = true;
      for (const k in { ...seen, ...out, ...mine }) {
        if (drop(k)) delete out[k];
        else if (text(mine[k]) != text(base[k])) {
          dirty = true;
          out[k] = mine[k];
        } else if (text(out[k]) != text(seen?.[k])) {
          theirs = true;
          try {
            if (!(k in out)) delete store[k];
            else if (shape(out[k]) && shape(out[k]) == shape(mine[k]))
              merge(store[k], out[k], true);
            else store[k] = out[k];
            base[k] = read()[k]; // now, in case the save below fails
          } catch {
            /* a subscriber threw, or this key is computed() here */
          }
        } else out[k] ??= mine[k]; // a new default key
      }
      busy = false;
      if (dirty) {
        if (lost) {
          // A backup is never overwritten
          if (!s!.getItem(key + ".backup")) s!.setItem(key + ".backup", lost);
          lost = null;
        }
        out.version = ver ?? out.version;
        s!.setItem(key, text(out));
      }
      seen = parse(s!.getItem(key));
      base = theirs ? read() : mine;
    } catch {
      /* quota / serialization errors */
    }
  };

  let timer: ReturnType<typeof setTimeout> | 0 | undefined; // timer: pending debounce handle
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
  const unsub = store.subscribe(
    () => {
      if (!ms) return save();
      clearTimeout(timer);
      timer = setTimeout(flush, ms);
      // The page may close before the timer fires
      g.addEventListener?.("pagehide", flush);
    },
    { skipInitialCall: true }
  );

  base = read();
  // Other tabs get "storage". A page that comes back through the Back button
  // missed those events, so it looks again on "pageshow".
  g.addEventListener?.("storage", save);
  g.addEventListener?.("pageshow", save);
  return () => {
    g.removeEventListener?.("storage", save);
    g.removeEventListener?.("pageshow", save);
    unsub();
    flush();
  };
}
