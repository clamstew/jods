// Lean IndexedDB persistence. SSR, blocked, or failing IndexedDB resolve to a no-op.
import { bad, merge, type WebPersistOptions } from "./web-storage";

export interface IndexedDBPersistOptions<T = any> extends WebPersistOptions<T> {
  dbName?: string;
  storeName?: string;
}

const noop = (): void => {};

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
  const o: IndexedDBPersistOptions<T> =
    typeof keyOrOptions == "string" ? maybeOptions || {} : keyOrOptions || {};
  const key = typeof keyOrOptions == "string" ? keyOrOptions : o.key || "jods";
  const dn = o.dbName || "jods"; // dn: database name
  const sn = o.storeName || "persist"; // sn: object store name

  let idb: IDBFactory | undefined; // idb: indexedDB factory
  try {
    idb = globalThis.indexedDB;
  } catch {
    return noop;
  }
  if (!idb) return noop;

  let db: IDBDatabase | undefined; // db: open database
  // open: versionless open, or open at v when creating a missing store
  const open = (v?: number) =>
    new Promise<IDBDatabase>((ok, fail) => {
      const r = v ? idb!.open(dn, v) : idb!.open(dn); // r: open request
      r.onupgradeneeded = () => {
        const d = r.result; // d: upgrading database
        if (!d.objectStoreNames.contains(sn)) d.createObjectStore(sn);
      };
      r.onsuccess = () => {
        const d = r.result; // d: opened database
        d.onversionchange = () => {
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
    db = await ready();
  } catch {
    return noop;
  }

  const inc = o.include; // inc: top-level allow list
  const exc = o.exclude; // exc: top-level deny list
  const ver = o.version; // ver: schema version
  // drop: skip top-level key
  const drop = (k: string): boolean =>
    (!!inc && inc.indexOf(k) < 0) ||
    (!!exc && exc.indexOf(k) >= 0) ||
    (ver !== undefined && k == "version");

  let say = o.onError || console.error; // say: tells the app about an error, or the console once
  let lost = true; // lost: stored value could not be loaded
  try {
    // raw: stored value
    const raw = await done(db.transaction(sn).objectStore(sn).get(key));
    if (typeof raw != "string") lost = false;
    else {
      let data: any = JSON.parse(raw); // data: parsed snapshot
      if (data && typeof data == "object" && !Array.isArray(data)) {
        if (ver !== undefined && data.version !== ver)
          data = o.migrate ? o.migrate(data) : (lost = false); // no migrate: start fresh
        if (data && typeof data == "object" && !Array.isArray(data)) {
          merge(store, data, false, drop);
          lost = false;
        }
      }
    }
  } catch (err) {
    say(err); // cut off, or `migrate` threw
  }

  let pending: Promise<void> | 0 = 0; // pending: in-flight save
  const save = (): Promise<void> =>
    (pending = (async () => {
      try {
        const snap = JSON.parse(JSON.stringify(store)); // snap: JSON snapshot
        for (const k of Object.keys(snap)) {
          if (bad(k) || drop(k)) delete snap[k];
        }
        if (ver !== undefined) snap.version = ver;
        // d: connection for this save. No await when it is open: the page may be closing.
        const d = db || (await ready());
        const t = d.transaction(sn, "readwrite").objectStore(sn); // t: write transaction
        if (lost) {
          const bak = key + ".backup"; // bak: backup key, never overwritten
          const old = await done(t.get(key)); // old: value about to be replaced
          if (old && !(await done(t.get(bak)))) await done(t.put(old, bak));
        }
        t.put(JSON.stringify(snap), key);
        t.transaction.commit?.(); // a closing page drops writes not committed yet
        // The transaction, not only the `put`: with a full storage, the `put` still works
        await done(t.transaction);
        lost = false;
      } catch (err) {
        say?.(err);
        say = o.onError!; // the console only once
      }
    })());

  let timer: ReturnType<typeof setTimeout> | 0 = 0; // timer: pending debounce handle
  const ms = o.debounceMs ?? 100; // ms: save delay
  const g: any = globalThis;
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
      if (!ms) {
        save();
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(flush, ms);
      leave("addEventListener");
    },
    { skipInitialCall: true }
  );

  const close = (): void => {
    try {
      if (db) db.close();
    } catch {
      /* already closed */
    }
    db = undefined;
  };

  return () => {
    unsub();
    flush();
    if (pending) pending.then(close, close);
    else close();
  };
}
