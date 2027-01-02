// Lean sessionStorage persistence. SSR and blocked storage return a no-op unsubscribe.
// The storage belongs to one tab, but not to one page: a page that comes back through the
// Back button still has its old values. So it looks at the storage again, and takes the
// top-level keys that another page changed.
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
  let unsub: any; // unsub: store unsubscribe. Not set yet in the first call, which is not about a change
  let timer: any; // timer: debounce handle, set as long as a change is not saved
  let later: any; // later: second look after Back, in case the next page saved late. 1 while merging

  // Saves a waiting change. If there is none, a page that comes back takes what another
  // page saved. The first call loads.
  const save = (event?: any): void => {
    // Leaving the page ends the look. Load first, or a waiting write can replace a late save
    if ((event?.type == "pagehide" || event?.type == "visibilitychange") && later) {
      later = (clearTimeout(later), 0);
      save({ persisted: 1 });
      if (timer) save();
      return;
    }
    const again: any = s;
    let wrote: any; // wrote: this call saved
    try {
      // Only in a browser. New versions of Node have a sessionStorage too, one for all visitors
      const raw = (s = window && sessionStorage).getItem(key);
      // Hold a write during the 200 ms look. The later look has persisted true and no type, so it loads.
      if (timer && !later && (event?.type || !event?.persisted)) {
        timer = 0;
        const snap = JSON.parse(JSON.stringify(store)); // snap: JSON snapshot
        for (const k in snap) if (drop(k)) delete snap[k];
        snap.version = ver ?? snap.version;
        // A backup is never overwritten
        if (!seen && raw && !s.getItem(key + ".backup")) s.setItem(key + ".backup", raw);
        s.setItem(key, JSON.stringify(snap));
        seen = snap;
        wrote = 1;
      } else if (raw && event?.persisted) {
        const old = seen;
        const waits = timer; // waits: a change typed while this page looked
        seen = 0;
        let data: any = JSON.parse(raw); // data: parsed snapshot
        if (shape(data) == 1 && ver != undefined && ver !== data.version)
          data = again ? 0 : o.migrate ? o.migrate(data) : {}; // no migrate: start fresh
        if (shape(data) == 1) {
          seen = JSON.parse(raw); // not `data`: the store takes the objects in it, and changes them
          // Only what changed there: a value here can be one that could not be saved,
          // or one this page changed after it came back
          later = 1; // hold the save that merge would start, or onSave runs twice
          merge(
            store,
            data,
            again,
            (k) =>
              drop(k) ||
              JSON.stringify(data[k]) == JSON.stringify(old[k]) ||
              (unsub && k in old && JSON.stringify(store[k]) != JSON.stringify(old[k]))
          );
          later = 0;
          timer = waits; // keep a write that waited for the look. Else a save could drop the next page
        }
      }
    } catch (err) {
      // Cut off, or `migrate` threw. Blocked storage says nothing: `s` is not set
      if (later == 1) later = 0;
      if (s) {
        say?.(err);
        if (again) say = o.onError!; // the console only once
      }
    }
    // A throw from onSave is not a failed save: the value is already stored
    if (wrote)
      try {
        o.onSave?.();
      } catch (err) {
        console.error(err);
      }
    // Back can show this page before the next page has saved. Look again a moment later.
    // pagehide can also have persisted true, so only pageshow starts the look.
    if (event?.type == "pageshow" && event.persisted && unsub) {
      clearTimeout(later);
      later = setTimeout(() => {
        later = 0;
        if (unsub) {
          save({ persisted: 1 });
          if (timer) save();
        }
      }, 200);
    }
  };

  save({ persisted: 1 });
  if (!s) return save; // does nothing, because nothing waits
  unsub = store.subscribe(() => {
    if (unsub) {
      clearTimeout(timer);
      timer = setTimeout(save, ms);
      if (!ms) save();
    }
  });
  // Save early when the page closes, or when it is hidden: a phone can end a hidden page
  // without "pagehide". These hold the store in memory until the app stops saving.
  const listen = (call: any): void => {
    call?.("pageshow", save);
    call?.("pagehide", save);
    call?.("visibilitychange", save);
  };
  listen(globalThis.addEventListener);
  return () => {
    listen(globalThis.removeEventListener);
    if (later) save({ persisted: 1 });
    later = (clearTimeout(later), 0);
    unsub();
    unsub = 0;
    save();
  };
}
