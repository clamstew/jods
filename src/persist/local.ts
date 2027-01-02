/**
 * Coding agents: `AGENTS.d.ts` in this package has the main entries on one page, with examples.
 */
// Open tabs share a key. A save keeps what another tab changed and this tab did not,
// and puts it into the store: top-level keys, keys of nested objects, places in a list.
// When both changed the same place, the last save wins for that top-level key.
// localStorage has no lock, so of two saves at the same moment one can still be
// lost. sessionStorage belongs to one tab, so none of this
// is in web-storage.ts: `jods/persist/session` would pay for it. The load, backup,
// pagehide and pageshow rules are alike there, so a fix here may be needed there too.
import { bare, COMPUTED_SYMBOL, close, isOpen, NODE, open } from "../core/store/engine";
import { apart } from "../diff/apart";
import { bad, shape, type WebPersistOptions } from "./web-storage";

export type { WebPersistOptions };

export interface LocalPersistOptions<T = any> extends WebPersistOptions<T> {
  /**
   * Can the app use what is stored? When it returns false or throws, the store keeps its
   * own values, and the next save replaces what was stored. That goes to `<key>.backup` first,
   * and to `<key>.backup2` when there is a backup already.
   */
  validate?: (stored: any) => boolean | { valid: boolean; message?: string };
}

const text = JSON.stringify;
// parse: the value in `raw`, or without it a copy of `value` as JSON keeps it
const parse = (raw?: string | null, value?: unknown): any => {
  try {
    return JSON.parse(raw || text(value));
  } catch {
    /* nothing stored, cut off, or a value that JSON cannot write */
  }
};

// Mirrors web-storage merge, bound to NODE / COMPUTED_SYMBOL already imported for #430.
// Keeps Symbol.for out of this entry so session can stay on the lean path.
const merge = (t: any, d: any, exact?: boolean): void => {
  const raw = bare(t); // raw: nested proxy target
  for (const k in exact && raw)
    if (!(k in d || typeof raw[k] == "function")) delete t[k];
  for (const k in d) {
    try {
      if (!bad(k) && !raw[k]?.[COMPUTED_SYMBOL]) put(t, k, d[k], exact);
    } catch {
      /* skip read-only computed() keys */
    }
  }
  if (shape(d) > 1) t.length = d.length;
};

// put: `v` as t[k]. An object that is there stays, and gets the values.
const put = (t: any, k: string, v: any, exact?: boolean): void => {
  const type = shape(v);
  const c = t[k]; // c: current live value
  if (type && type == shape(c)) merge(c, v, exact || type > 1);
  else if (v === undefined) delete t[k];
  else t[k] = v;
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
 * Loads what is stored before it returns, then saves each change by itself and takes over what
 * other tabs change. Damaged data is not loaded, and a full or blocked storage throws nothing.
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
  // While sync() is active on this store, neither storage/pageshow events nor saves take
  // values from other tabs (#430).
  // Positive `==` (not early-return `!=`) keeps the minified gate small.
  const save = (event?: any): void => {
    let saved: any; // saved: this call wrote the store
    // NODE.y: sync() refcount on the store node
    if ((event?.key ?? key) == key && !(store[NODE].y && event?.type))
      try {
        const first: any = !s;
        // Only in a browser. New versions of Node have a localStorage too, one for all visitors
        const raw = (s = window && localStorage).getItem(key);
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

        busy = 1;
        const batched = isOpen(store); // batched: a batch of the app is open
        open(store); // subscribers run once, when every value is complete
        // clash: more than 1 when both tabs made an item with the same new id, as `nextId++` does.
        // Then nothing is merged, or two items would have that id. Once it is 1, it stays: what
        // comes in from the other tab after that is no clash. And to count takes long.
        let clash = 2;
        const comes: any = {}; // comes: what goes into the store
        // Initial load still hydrates. Later saves while synced write the store as it is.
        for (const k in !(store[NODE].y && !first) && last) {
          try {
            if (!drop(k) && text(out[k]) != text(seen[k])) {
              // Merge what this tab changed and did not save: a waiting change, or in an open batch
              // one that is not told yet.
              const mine = (!event || timer || batched) && text(now[k]) != text(seen[k]);
              // This looks at everything, so not for each number and text. It reads `store`:
              // `both` changes `now`, even if it throws.
              if (mine && clash > 1 && shape(now[k]))
                clash = 1 + ids(seen, out) + ids(seen, store) - ids(seen, out, store) - ids(seen);
              comes[k] = mine ? parse("", both(seen[k], now[k], out[k], clash)) : out[k];
              // As for the store below. So the keys of an item get the same order in both,
              // which `text` compares too. A copy, because the store may change `out[k]`.
              put(seen, k, parse("", out[k]), true);
            }
          } catch {
            // Both tabs changed the same place
          }
        }
        if (text(comes) != "{}") apart(store, () => ({ ...parse("", store), ...comes }));
        for (const k in comes)
          try {
            put(store, k, comes[k], !first); // the first time only lists are exact
          } catch {
            // The value is frozen
          }
        try {
          close();
        } catch {
          /* a subscriber threw */
        }
        busy = 0;

        if (!event) {
          now = parse("", store);
          for (const k in now) if (drop(k)) delete now[k];
          now.version = ver ?? now.version; // throws when JSON cannot write the store
          if (raw && raw != used) {
            const bak = key + ".backup"; // bak: backup key. The first one stays, the latest one gets a 2
            const old = s.getItem(bak); // old: first backup
            if (old != raw) s.setItem(bak + (old ? 2 : ""), raw);
          }
          s.setItem(key, text(now));
          last = seen = now;
          saved = 1;
        }
      } catch (err) {
        // Blocked storage at the start says nothing: `s` is not set yet
        if (s) {
          say?.(err);
          say = o.onError!;
          if (!event) timer ||= o; // after onError, which can call stop()
        }
      }
    // A throw from onSave is not a failed save: the value is already stored
    if (saved)
      try {
        o.onSave?.();
      } catch (err) {
        console.error(err);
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
