/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Lean `localStorage` persistence (`jods/persist/local`).
 * Store-first API; SSR and blocked storage return a no-op unsubscribe.
 *
 * Open tabs share a key. A save keeps every top-level key that another tab
 * changed and this tab did not, and puts those into the store. When both changed
 * a key, the last save wins. localStorage has no lock, so of two saves at the same
 * moment one can still be lost. sessionStorage belongs to one tab, so none of this
 * is in web-storage.ts: `jods/persist/session` would pay for it. The load, backup
 * and pagehide rules are the same there, so a fix here may be needed there too.
 */
import { bad, merge, shape, type WebPersistOptions } from "./web-storage";

export type { WebPersistOptions };

export interface LocalPersistOptions<T = any> extends WebPersistOptions<T> {
  /**
   * Can the app use what is stored? Runs after `migrate`, at the start and each time
   * jods looks at the storage again. When it returns false or throws, nothing is
   * loaded: the store keeps its own values, and the next save replaces what was
   * stored. That goes to `<key>.backup` first, unless there is a backup already.
   */
  validate?: (stored: any) => boolean | { valid: boolean; message?: string };
  /**
   * A save failed, for example because the storage is full, or `migrate` threw. The
   * store keeps its values, and the next change tries again. Without it, the first
   * error goes to the console. Not called when the browser blocks the storage.
   */
  onError?: (error: any) => void;
}

const text = JSON.stringify;
// STORE_QUIET of core/store/store-meta.ts: no subscriber of the store runs.
// By name, because importing that file costs more bytes.
const QUIET: any = /*#__PURE__*/ Symbol.for("jods.sq");
// parse: the value in `raw`, or without it a copy of `value` as JSON keeps it
const parse = (raw?: string | null, value?: unknown): any => {
  try {
    return JSON.parse(raw || text(value));
  } catch {
    /* nothing stored, cut off, or a value that JSON cannot write */
  }
};

/**
 * Loads what is stored, then saves each change and follows other tabs.
 * Damaged JSON is not loaded. When the storage is full, nothing throws.
 *
 * ```ts
 * persist(notes, "notes", { validate: data => Array.isArray(data.list) });
 * ```
 */
export function persist<T extends object>(
  store: T,
  options?: LocalPersistOptions<T>
): () => void;
export function persist<T extends object>(
  store: T,
  key: string,
  options?: LocalPersistOptions<T>
): () => void;
export function persist(
  store: any,
  keyOrOptions?: string | LocalPersistOptions,
  maybeOptions?: LocalPersistOptions
): () => void {
  const o: LocalPersistOptions = maybeOptions || Object(keyOrOptions); // o: persist options
  const key = typeof keyOrOptions == "string" ? keyOrOptions : o.key || "jods";

  const g: any = globalThis;
  const { version: ver, debounceMs: ms = 100 } = o; // ver: schema version, ms: save delay
  const drop = (k: string): boolean | undefined =>
    bad(k) ||
    o.include?.includes(k) === false ||
    o.exclude?.includes(k) ||
    (ver != undefined && k == "version"); // drop: skip top-level key

  // read: a copy of the store's values that are saved, or undefined when JSON cannot write one
  const read = () => {
    const data = parse("", store);
    for (const k in data) if (drop(k)) delete data[k];
    return data;
  };

  const sc = store[Symbol.for("jods.sc")] || {}; // sc: subscriptionContext, STORE_CTX
  let s: Storage | undefined; // s: localStorage
  let base: any = read() || {}; // base: the store's values that are saved, or came from storage
  let seen: any; // seen: what was stored when this tab last looked
  let found: string | null | undefined; // found: what was stored at the start
  let lost: string | null | undefined; // lost: stored value that could not be loaded
  let say = o.onError || console.error; // say: tells the app about an error, or the console once
  let busy: 0 | 1 | undefined; // busy: stored values are going into the store

  // Takes what other tabs changed, then saves what this tab changed. The first call
  // loads. With an event it only takes, and a waiting change keeps its own timer:
  // if every tab saved on an event, they would all save at once and lose changes.
  const save = (event?: any): void => {
    if ((event?.key ?? key) != key) return;
    try {
      s = localStorage;
      const first: any = !seen;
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

      const raw = out;
      if (first) {
        found = lost = raw;
        seen = {};
      }
      out = parse(out);
      // Saved by another version of the app: load it with migrate, or start fresh.
      // Only at the start. Later, a tab with another version saved it, maybe a newer one.
      if (shape(out) == 1 && ver != undefined && out.version !== ver)
        out = first && (o.migrate ? o.migrate(out) : (lost = null));
      let ok: any; // ok: can the app use the stored value?
      try {
        ok = shape(out) == 1 && (o.validate ? o.validate(out) : 1);
        ok = ok?.valid ?? ok;
      } catch {
        /* no */
      }
      if (ok) lost = null;
      // That version, cleared, cut off or not valid. It stays until this tab changes
      // something, and then this tab's values replace it. New since the start: back it up.
      else {
        if (raw != found) lost = raw;
        out = seen = {};
      }

      busy = 1;
      // wait: other readers, such as subscribers of another store. They run once,
      // when every value is complete: a half merged list has holes for them too.
      const wait: any = new Set();
      const queues = { p: wait, c: wait };
      for (const k in { ...now, ...out }) {
        // bq: batchQueues, set already while a batch of this store is open. For each
        // key, because a subscriber that ran for the last one can end or start a batch.
        sc.bq ||= queues;
        try {
          if (!(k in kept || drop(k)) && text(out[k]) != text(seen[k])) {
            seen[k] = parse("", out[k]); // a copy, because the store may change `out[k]`
            const live = store[k];
            const type = shape(out[k]);
            if (type && type == shape(live) && now[k]) {
              // Subscribers run once, when the value is complete. One that rewrites
              // a half merged list would leave holes in it.
              const quiet = sc[QUIET]; // on while a batch is open
              sc[QUIET] = 1;
              try {
                merge(live, out[k], type > first); // the first time only lists are exact
                live[QUIET] = 1; // a key nobody sees: dropping it tells the subscribers
              } finally {
                sc[QUIET] = quiet; // also when the value is frozen
              }
              delete live[QUIET];
            } else if (k in out) store[k] = out[k];
            else delete store[k];
          }
        } catch {
          /* a subscriber threw */
        }
      }
      if (sc.bq == queues) sc.bq = 0;
      for (const run of wait) {
        try {
          (run.__fw || run)(); // __fw: foreign wrapper
        } catch {
          /* a subscriber threw */
        }
      }
      busy = 0;

      now = read();
      // Before the write below, which can fail: a change that is not saved stays one
      base = { ...now, ...kept };
      if (dirty) {
        if (lost) {
          // A backup is never overwritten
          if (!s.getItem(key + ".backup")) s.setItem(key + ".backup", lost);
          lost = null;
        }
        s.setItem(key, (out = text({ ...now, ...(ver != undefined && { version: ver }) })));
        seen = parse(out);
        base = now;
      }
    } catch (err) {
      // Blocked storage at the start says nothing: `seen` is not set yet
      if (seen) {
        say?.(err);
        say = o.onError!;
      }
    }
  };

  let timer: ReturnType<typeof setTimeout> | 0 | undefined; // timer: pending debounce handle
  // flush: save a waiting write now
  const flush = (): void => {
    clearTimeout(timer);
    if (timer) save((timer = 0));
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
    },
    { skipInitialCall: true }
  );

  save();
  // These hold the store in memory until the app stops saving. "storage" needs that.
  // listen: other tabs get "storage". A page that comes back through the Back button
  // missed those events, so it looks again on "pageshow". Save early when the page
  // closes, or when it is hidden: a phone can end a hidden page without "pagehide".
  const listen = (call: string): void => {
    g[call]?.("storage", save);
    g[call]?.("pageshow", save);
    g[call]?.("pagehide", flush);
    g[call]?.("visibilitychange", flush);
  };
  if (s) listen("addEventListener");
  else unsub();
  return () => {
    listen("removeEventListener");
    unsub();
    flush();
  };
}
