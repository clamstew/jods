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
  const sk = dn + "\n" + sn + "\n" + key; // sk: sessionStorage spill key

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
  // id: new with each save, because the same text can be stored again later. It is stored at `[key]`,
  // which is never the name of another store
  let id: any;
  let seen: any = "{}"; // seen: the values in it, as text. 0 when they could not be loaded
  let timer: any; // timer: debounce handle, set as long as a change is not saved
  let busy: any; // busy: looking what is stored. A save now could remove what another page saved
  let later: any; // later: second look after Back, in case the next page saved late
  let stop: any; // stop: dispose is loading. A save then must not undo a clear
  let dead: any; // dead: dispose ran. Do not write the key back if it was cleared

  // snap: JSON text a save writes. Date and similar values become what JSON already stores
  const snap = (): string => {
    const data = JSON.parse(text(store)); // data: JSON snapshot
    for (const k in data) if (drop(k)) delete data[k];
    data.version = ver ?? data.version;
    return text(data);
  };

  // Loads. Looks again when the page comes back through the Back button, and takes the
  // top-level keys that another page changed: this page still has its old values.
  const load = async (event?: any): Promise<void> => {
    busy = 1; // a waiting change is saved below
    try {
      const d = db || (await ready());
      const t = d.transaction(sn).objectStore(sn); // t: read transaction
      let raw = await done(t.get(key));
      id = await done(t.get([key]));
      try {
        // The spill counts only if nobody saved since: it could be older than what is stored
        const [then, mine] = JSON.parse(sessionStorage[sk]);
        if ("" + raw + id == then) raw = mine;
        else sessionStorage.removeItem(sk);
      } catch {
        /* no spill, or no sessionStorage */
      }
      if (raw && raw != last) {
        const old = JSON.parse(seen);
        seen = 0;
        let data: any = JSON.parse((last = raw)); // data: parsed snapshot
        if (shape(data) == 1 && ver != undefined && ver !== data.version)
          data = event ? 0 : o.migrate ? o.migrate(data) : {}; // no migrate: start fresh
        if (shape(data) == 1) {
          seen = text(data);
          // A key that did not change there keeps its value here, which can be a waiting change.
          // So does one this page changed and has not saved, as after typing during the look
          const waits = timer;
          merge(
            store,
            data,
            event,
            (k) =>
              drop(k) ||
              (event &&
                (text(old[k]) == text(data[k]) ||
                  (k in old && text(store[k as keyof T]) != text(old[k]))))
          );
          timer = waits; // that is stored already. A save could remove what another page saves now
        }
      }
    } catch (err) {
      busy = seen = 0; // first, because onError can throw too
      say?.(err); // cut off, or `migrate` threw
    }
    busy = 0;
    flush();
    try {
      if (seen && sessionStorage[sk]) save();
    } catch {
      /* no sessionStorage */
    }
  };

  let pending: Promise<void> | 0 = 0; // pending: in-flight save
  const save = (): Promise<void> =>
    (pending = (async () => {
      let wrote: any; // wrote: this save stored the snapshot
      try {
        if (dead && last) {
          const d0 = db || (await ready());
          if (!(await done(d0.transaction(sn).objectStore(sn).get(key)))) return;
        }
        const raw = snap();
        // d: connection for this save. No await when it is open: the page may be closing.
        const d = db || (await ready());
        const t = d.transaction(sn, "readwrite").objectStore(sn); // t: write transaction
        if (!seen) {
          const bak = key + ".backup"; // bak: backup key. The first one stays, the latest one gets a 2
          const old = await done(t.get(key)); // old: value about to be replaced
          const was = await done(t.get(bak)); // was: first backup
          // In the same transaction as the save below: if one of them fails, nothing is replaced
          if (old && old != was) t.put(old, was ? bak + 2 : bak);
        }
        const now = Math.random(); // now: id of this save
        t.put(raw, key);
        t.put(now, [key]);
        t.transaction.commit?.(); // a closing page drops writes not committed yet
        // The transaction, not only the `put`: with a full storage, the `put` still works
        await done(t.transaction);
        last = seen = raw;
        id = now;
        try {
          sessionStorage.removeItem(sk);
        } catch {
          /* no sessionStorage */
        }
        wrote = 1;
      } catch (err) {
        say?.(err);
        say = o.onError!; // the console only once
      }
      // A throw from onSave is not a failed save: the value is already stored
      if (wrote)
        try {
          o.onSave?.();
        } catch (err) {
          console.error(err);
        }
    })());

  // flush: save a waiting write now. Not during the 200 ms look: that save would
  // put old keys back over a late save
  const flush = (): void => {
    if (timer && !busy && !later && !stop) {
      timer = 0;
      save();
    }
  };
  await load();
  // leave: spill a waiting write with what was stored before it, then flush. WebKit can drop
  // the IndexedDB commit. Not over a text that could not be loaded: that needs its backup
  const leave = (): any => {
    if (later) return (later = (clearTimeout(later), 0)), load({ persisted: 1 }).then(leave);
    try {
      if (timer && seen) sessionStorage[sk] = text(["" + last + id, snap()]);
    } catch {
      /* quota, private mode, or no sessionStorage */
    }
    flush();
  };
  // hide: not when the page is shown again. Then it looks first, or it would save old values
  const hide = (): void => {
    if (document.hidden) leave();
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
  // Back can show this page before the next page has saved. Look again a moment later.
  const shown = (event?: any) => (
    load(event),
    event?.persisted &&
      (later = (clearTimeout(later), setTimeout(() => ((later = 0), on && load(event)), 200)))
  );
  const listen = (call: string): void => {
    const g: any = globalThis;
    g[call]?.("pageshow", shown);
    g[call]?.("pagehide", leave);
    g[call]?.("visibilitychange", hide);
  };
  listen("addEventListener");

  const close = (): void => {
    db?.close();
    db = undefined;
  };

  return () => {
    listen("removeEventListener");
    const looking = later;
    later = (clearTimeout(later), 0);
    on = 0;
    unsub();
    busy = 0;
    dead = looking;
    stop = looking;
    // Load first when the look is still waiting. Save only if the key is still there:
    // dispose then a clear must not write the data back.
    const done = () => (pending ? pending.then(close) : close());
    if (!looking) {
      flush();
      done();
    } else
      load({ persisted: 1 }).then(() => {
        stop = 0;
        const d = db;
        if (!d) return done();
        const q = d.transaction(sn).objectStore(sn).get(key);
        q.onsuccess = () => {
          if (q.result) flush();
          done();
        };
      });
  };
}
