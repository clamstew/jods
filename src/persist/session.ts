// Lean sessionStorage persistence. SSR and blocked storage return a no-op unsubscribe.
// The storage belongs to one tab, but not to one page: a page that comes back through the
// Back button still has its old values. So it looks at the storage again, and takes the
// top-level keys that another page changed.
import { apart } from "../diff/apart";
import { merge, shape, type WebPersistOptions } from "./web-storage";

export type { WebPersistOptions };

/**
 * `jods/persist/local` for sessionStorage: loads what is stored, then saves each change.
 * Damaged data is not loaded, and a full or blocked storage throws nothing.
 */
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

  let s: Storage | undefined; // s: sessionStorage
  const { version: ver, debounceMs: ms = 100 } = o; // ver: schema version, ms: save delay
  const drop = (k: string): boolean | undefined =>
    o.include?.includes(k) == false ||
    o.exclude?.includes(k) ||
    (k == "version" && ver != undefined); // drop: skip top-level key

  let say = o.onError || console.error; // say: tells the app about an error, or the console once
  let seen: any = {}; // seen: what was stored when this page last looked. 0: could not be loaded
  let on: any; // on: subscribed. The first call is not about a change
  let timer: any; // timer: debounce handle, set as long as a change is not saved

  // Saves a waiting change. If there is none, a page that comes back takes what another
  // page saved. The first call loads.
  const save = (event?: any): void => {
    const again: any = s;
    try {
      const raw = (s = sessionStorage).getItem(key);
      if (timer) {
        timer = 0;
        const snap = JSON.parse(JSON.stringify(store)); // snap: JSON snapshot
        for (const k in snap) if (drop(k)) delete snap[k];
        snap.version = ver ?? snap.version;
        // A backup is never overwritten
        if (!seen && raw && !s.getItem(key + ".backup")) s.setItem(key + ".backup", raw);
        s.setItem(key, JSON.stringify(snap));
        seen = snap;
      } else if (raw && event?.persisted) {
        const old = seen;
        seen = 0;
        let data: any = JSON.parse(raw); // data: parsed snapshot
        if (shape(data) == 1 && ver != undefined && ver !== data.version)
          data = again ? 0 : o.migrate ? o.migrate(data) : {}; // no migrate: start fresh
        if (shape(data) == 1) {
          seen = JSON.parse(raw); // not `data`: the store takes the objects in it, and changes them
          // Only what changed there: a value here can be one that could not be saved
          const stays = (k: string): any => drop(k) || JSON.stringify(data[k]) == JSON.stringify(old[k]);
          apart(store, () => {
            const next = JSON.parse(JSON.stringify(store));
            for (const k in data) if (!stays(k)) next[k] = data[k];
            return next;
          });
          merge(store, data, again, stays);
          timer = 0; // that is stored already. A save could remove what another page saves now
        }
      }
    } catch (err) {
      // Cut off, or `migrate` threw. Blocked storage says nothing: `s` is not set
      if (s) {
        say?.(err);
        if (again) say = o.onError!; // the console only once
      }
    }
  };

  save({ persisted: 1 });
  if (!s) return save; // does nothing, because nothing waits
  // unsub: store unsubscribe
  const unsub = store.subscribe(() => {
    if (on) {
      clearTimeout(timer);
      timer = setTimeout(save, ms);
      if (!ms) save();
    }
    on = 1;
  });
  // Save early when the page closes, or when it is hidden: a phone can end a hidden page
  // without "pagehide". These hold the store in memory until the app stops saving.
  const listen = (call: string): void => {
    (globalThis as any)[call]?.("pageshow", save);
    (globalThis as any)[call]?.("pagehide", save);
    (globalThis as any)[call]?.("visibilitychange", save);
  };
  listen("addEventListener");
  return () => {
    listen("removeEventListener");
    unsub();
    save();
  };
}
