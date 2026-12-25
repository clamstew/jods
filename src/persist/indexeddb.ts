// Lean IndexedDB persistence. SSR, blocked, or failing IndexedDB resolve to a no-op.
import { merge, shape, type WebPersistOptions } from "./web-storage";

export interface IndexedDBPersistOptions<T = any> extends WebPersistOptions<T> {
  dbName?: string;
  storeName?: string;
}

const text = JSON.stringify;

// r: IndexedDB request, or a transaction
function done(r: any): Promise<any> {
  return new Promise((ok, fail) => {
    r.onsuccess = r.oncomplete = () => ok(r.result);
    r.onerror = r.onabort = (event: any) => fail(event.target.error);
  });
}

/** `jods/persist/local` for IndexedDB. Wait for it: `await persist(notes, "notes")` has loaded what is stored. */
export function persist<T extends object>(
  store: T,
  options?: IndexedDBPersistOptions<T>
): Promise<() => void>;
export function persist<T extends object>(
  store: T,
  key: string,
  options?: IndexedDBPersistOptions<T>
): Promise<() => void>;
export async function persist<T extends object>(
  store: T,
  keyOrOptions?: string | IndexedDBPersistOptions<T>,
  maybeOptions?: IndexedDBPersistOptions<T>
): Promise<() => void> {
  // o: persist options
  const o: IndexedDBPersistOptions<T> = maybeOptions || Object(keyOrOptions);
  const key = typeof keyOrOptions == "string" ? keyOrOptions : o.key || "jods";
  const dn = o.dbName || "jods"; // dn: database name
  const sn = o.storeName || "persist"; // sn: object store name

  let db: IDBDatabase | undefined; // db: open database
  // open: versionless open, or open at v when creating a missing store
  const open = (v?: number) =>
    new Promise<IDBDatabase>((ok, fail) => {
      const r = indexedDB.open(dn, v); // r: open request. Throws on a server, or when blocked
      r.onupgradeneeded = () => {
        const d = r.result; // d: upgrading database
        if (!d.objectStoreNames.contains(sn)) d.createObjectStore(sn);
      };
      r.onsuccess = () => {
        const d = r.result; // d: opened database
        // "close": someone cleared the site data
        d.onversionchange = d.onclose = () => {
          d.close();
          if (db == d) db = undefined;
        };
        ok((db = d));
      };
      r.onerror = () => fail(r.error);
    });
  // ready: reopen until this object store exists
  const ready = async (v?: number): Promise<IDBDatabase> => {
    try {
      const d = db || (await open(v)); // d: current connection
      if (d.objectStoreNames.contains(sn)) return d;
      db = undefined;
      d.close();
      return ready(d.version + 1);
    } catch (e: any) {
      db = undefined;
      if (e?.name == "VersionError") return ready();
      throw e;
    }
  };

  try {
    await ready();
  } catch {
    return () => {};
  }

  const { version: ver, debounceMs: ms = 100 } = o; // ver: schema version, ms: save delay
  const drop = (k: string): boolean | undefined =>
    o.include?.includes(k) == false ||
    o.exclude?.includes(k) ||
    (k == "version" && ver != undefined); // drop: skip top-level key

  let say = o.onError || console.error; // say: tells the app about an error, or the console once
  let last: any; // last: stored text when this page last looked
  let seen: any = "{}"; // seen: the values in it, as text. 0 when they could not be loaded
  let timer: any; // timer: debounce handle, set as long as a change is not saved
  // Loads. Looks again when the page comes back through the Back button, and takes the
  // top-level keys that another page changed: this page still has its old values.
  const load = async (event?: any): Promise<void> => {
    clearTimeout(timer); // a waiting change is saved below, or it would save old values
    try {
      const d = db || (await ready());
      const raw = await done(d.transaction(sn).objectStore(sn).get(key));
      if (raw && raw != last) {
        const old = JSON.parse(seen);
        seen = 0;
        let data: any = JSON.parse((last = raw)); // data: parsed snapshot
        if (shape(data) == 1 && ver != undefined && ver !== data.version)
          data = event ? 0 : o.migrate ? o.migrate(data) : {}; // no migrate: start fresh
        if (shape(data) == 1) {
          seen = text(data);
          // A key that did not change there keeps its value here, which can be a waiting change
          const waits = timer;
          merge(store, data, event, (k) => drop(k) || (event && text(old[k]) == text(data[k])));
          timer = waits; // that is stored already. A save could remove what another page saves now
        }
      }
    } catch (err) {
      seen = 0;
      say?.(err); // cut off, or `migrate` threw
    }
    flush();
  };

  let pending: Promise<void> | 0 = 0; // pending: in-flight save
  const save = (): Promise<void> =>
    (pending = (async () => {
      try {
        const snap = JSON.parse(text(store)); // snap: JSON snapshot
        for (const k in snap) if (drop(k)) delete snap[k];
        snap.version = ver ?? snap.version;
        // d: connection for this save. No await when it is open: the page may be closing.
        const d = db || (await ready());
        const t = d.transaction(sn, "readwrite").objectStore(sn); // t: write transaction
        if (!seen) {
          const bak = key + ".backup"; // bak: backup key, never overwritten
          const old = await done(t.get(key)); // old: value about to be replaced
          if (old && !(await done(t.get(bak)))) await done(t.put(old, bak));
        }
        const raw = text(snap);
        t.put(raw, key);
        t.transaction.commit?.(); // a closing page drops writes not committed yet
        // The transaction, not only the `put`: with a full storage, the `put` still works
        await done(t.transaction);
        last = seen = raw;
      } catch (err) {
        say?.(err);
        say = o.onError!; // the console only once
      }
    })());

  // flush: save a waiting write now
  const flush = (): void => {
    if (timer) {
      timer = 0;
      save();
    }
  };
  await load();
  // hide: not when the page is shown again. Then it looks first, or it would save old values
  const hide = (): void => {
    if (document.hidden) flush();
  };
  let on: any; // on: subscribed. The first call is not about a change
  // unsub: store unsubscribe
  const unsub = (store as any).subscribe(() => {
    if (on) {
      clearTimeout(timer);
      timer = setTimeout(flush, ms);
      if (!ms) flush();
    }
    on = 1;
  });
  // Save early when the page closes, or when it is hidden: a phone can end a hidden page
  // without "pagehide". These hold the store in memory until the app stops saving.
  const listen = (call: string): void => {
    const g: any = globalThis;
    g[call]?.("pageshow", load);
    g[call]?.("pagehide", flush);
    g[call]?.("visibilitychange", hide);
  };
  listen("addEventListener");

  const close = (): void => {
    db?.close();
    db = undefined;
  };

  return () => {
    listen("removeEventListener");
    unsub();
    flush();
    if (pending) pending.then(close, close);
    else close();
  };
}
