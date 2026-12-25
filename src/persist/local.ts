/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 *
 * Lean `localStorage` persistence (`jods/persist/local`).
 * Store-first API; SSR and blocked storage return a no-op unsubscribe.
 *
 * Open tabs share a key. A save keeps what another tab changed and this tab did not,
 * and puts it into the store: top-level keys, keys of nested objects, places in a list.
 * When both changed the same place, the last save wins for that top-level key.
 * localStorage has no lock, so of two saves at the same moment one can still be
 * lost. sessionStorage belongs to one tab, so none of this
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

// ids: how many different ids are in the data? Read from the JSON text, so in all lists.
const ids = (...data: any[]): number => new Set(text(data).match(/"id":[^,}]+/g)).size;

// both: `was` with the changes of both tabs. Throws when both changed the same place.
// An item of a list (inside > 1) counts as one place: the other tab may have moved the
// items, and then two different ones would be mixed. Changes `mine`.
const both = (was: any, mine: any, theirs: any, inside?: any): any => {
  const type = shape(mine);
  if (text(was) == text(mine)) return theirs;
  if (text(was) == text(theirs)) return mine;
  if (inside > 1 || !type || type != shape(theirs)) throw 0;
  for (const k in { ...was, ...theirs }) mine[k] = both(was[k], mine[k], theirs[k], type);
  // Without the places that one of the tabs took out: `undefined` has no text
  return type > 1 ? mine.filter(text) : mine;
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
    o.include?.includes(k) == false ||
    o.exclude?.includes(k) ||
    (k == "version" && ver != undefined); // drop: skip top-level key

  const sc = store[Symbol.for("jods.sc")] || {}; // sc: subscriptionContext, STORE_CTX
  let s: Storage | undefined; // s: localStorage
  // seen: what was stored when this tab last looked, so what this tab had before a
  // change that is not saved. Before that, the start values.
  let seen: any = { ...parse("", store) };
  // last: has each key that was ever stored, also deleted ones. A key that was never
  // stored is not deleted when a tab with an older app saves without it.
  let last: any;
  let used: string | null | undefined; // used: stored text that may be replaced
  let say = o.onError || console.error; // say: tells the app about an error, or the console once
  let busy: any; // busy: stored values are going into the store
  let timer: any; // timer: debounce handle, set as long as a change is not saved

  // Takes what other tabs changed, then saves what this tab changed. The first call
  // loads. With an event it only takes, and a waiting change keeps its own timer:
  // if every tab saved on an event, they would all save at once and lose changes.
  const save = (event?: any): void => {
    if ((event?.key ?? key) != key) return;
    try {
      const first: any = !s;
      const raw = (s = localStorage).getItem(key);
      let now = parse("", store); // now: the store's values
      let out = parse(raw); // out: what is stored
      if (shape(out) == 1 && ver != undefined && ver !== out.version)
        out = first && (o.migrate ? o.migrate(out) : (used = raw) && 0);
      let ok: any; // ok: can the app use the stored value?
      try {
        ok = shape(out) == 1 && (o.validate ? o.validate(out) : 1);
      } catch {
        /* no */
      }
      if (ok?.valid ?? ok) {
        used = raw;
        last = { ...last, ...out };
      } else out = seen;

      const wait: any = new Set();
      busy = wait.p = wait.c = wait;
      for (const k in last) {
        sc.bq ||= wait;
        const quiet = sc[QUIET]; // quiet: on while a batch is open
        try {
          if (!drop(k) && text(out[k]) != text(seen[k])) {
            // Merge what this tab changed and did not save: a waiting change, or in an open batch
            // one that is not told yet. The last argument of `both` is more than 1 when both tabs
            // made an item with the same new id, as `nextId++` does. Then nothing is merged, or
            // two items would have that id. It reads `store`: `both` changes `now`, even if it throws.
            const next =
              (!event || timer || quiet) && text(now[k]) != text(seen[k])
                ? parse(
                    "",
                    both(
                      seen[k],
                      now[k],
                      out[k],
                      1 + ids(seen, out) + ids(seen, store) - ids(seen, out, store) - ids(seen)
                    )
                  )
                : out[k];
            // As for the store below. So the keys of an item get the same order in both,
            // which `text` compares too. A copy, because the store may change `out[k]`.
            merge(seen, { ...seen, [k]: parse("", out[k]) }, true);
            if (shape(next) && shape(next) == shape(store[k])) {
              sc[QUIET] = 1;
              merge(store[k], next, shape(next) > first); // the first time only lists are exact
              store[k][QUIET] = 1; // a key nobody sees: dropping it tells the subscribers
              sc[QUIET] = quiet;
              delete store[k][QUIET];
            } else if (next === undefined) delete store[k];
            else store[k] = next;
          }
        } catch {
          // A subscriber threw, the value is frozen, or both tabs changed the same place
          sc[QUIET] = quiet;
        }
      }
      if (sc.bq == wait) sc.bq = 0;
      for (const run of wait) {
        try {
          (run.__fw || run)(); // __fw: foreign wrapper
        } catch {
          /* a subscriber threw */
        }
      }
      busy = 0;

      if (!event) {
        now = parse("", store);
        for (const k in now) if (drop(k)) delete now[k];
        now.version = ver ?? now.version; // throws when JSON cannot write the store
        // A backup is never overwritten
        if (raw && raw != used && !s.getItem(key + ".backup")) s.setItem(key + ".backup", raw);
        s.setItem(key, text(now));
        last = seen = now;
      }
    } catch (err) {
      // Blocked storage at the start says nothing: `s` is not set yet
      if (s) {
        say?.(err);
        say = o.onError!;
        if (!event) timer ||= o; // after onError, which can call stop()
      }
    }
  };

  // flush: save a waiting write now
  const flush = (): void => {
    clearTimeout(timer);
    if (timer) save((timer = 0));
  };
  // unsub: store unsubscribe
  const unsub = store.subscribe(() => {
    // What subscribers write now follows from the other tab's values. Saving it
    // could start an endless exchange, as with `updatedAt = Date.now()`.
    if (!busy && s) {
      clearTimeout(timer);
      timer = setTimeout(flush, ms);
      if (!ms) flush();
    }
  });

  save({});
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
