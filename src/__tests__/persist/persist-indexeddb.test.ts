import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { persist } from "../../persist/indexeddb";
import { flush as jodsFlush } from "../../index";

type RowMap = Map<string, unknown>;
type MemoryConn = { closed: boolean; db: any };
type MemoryDb = {
  version: number;
  stores: Map<string, RowMap>;
  connections: MemoryConn[];
};

function notFound(_storeName: string) {
  return new DOMException(
    `Failed to execute 'transaction' on 'IDBDatabase': One of the specified object stores was not found.`,
    "NotFoundError"
  );
}

function createMemoryIndexedDB(options?: {
  failOpen?: boolean;
  failWrite?: boolean;
  blocked?: boolean;
}) {
  const databases = new Map<string, MemoryDb>();
  const openConnections: MemoryConn[] = [];
  const blockedWaiters: Array<() => void> = [];

  const later = (fn: () => void) => {
    queueMicrotask(fn);
  };

  const liveConnections = (rec: MemoryDb) =>
    rec.connections.filter((conn) => !conn.closed);

  const factory = {
    open(name: string, version?: number) {
      let pending = true;
      let storedError: unknown = options?.failOpen ? new Error("open failed") : null;
      const req: any = {
        result: undefined,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
        get error() {
          if (pending) {
            throw new DOMException(
              "Failed to read the 'error' property from 'IDBRequest': The request has not finished.",
              "InvalidStateError"
            );
          }
          return storedError;
        },
      };

      const finish = (error?: unknown) => {
        pending = false;
        if (error) storedError = error;
      };

      const completeOpen = () => {
        const existing = databases.get(name);
        const currentVersion = existing?.version ?? 0;
        if (version != null && currentVersion > 0 && version < currentVersion) {
          finish(
            new DOMException(
              "The requested version is less than the existing version.",
              "VersionError"
            )
          );
          req.onerror?.({ target: req });
          return;
        }

        const created = !existing;
        const rec: MemoryDb =
          existing ?? { version: version ?? 1, stores: new Map(), connections: [] };
        databases.set(name, rec);
        const needsUpgrade =
          created || (version != null && version > currentVersion);

        if (needsUpgrade && liveConnections(rec).length) {
          for (const conn of liveConnections(rec)) {
            conn.db.onversionchange?.({ target: conn.db });
          }
          if (liveConnections(rec).length) {
            req.onblocked?.({ target: req });
            blockedWaiters.push(completeOpen);
            return;
          }
        }

        if (needsUpgrade) rec.version = version ?? rec.version;

        const conn: MemoryConn = { closed: false, db: undefined };
        const db = {
          version: rec.version,
          onversionchange: null as null | ((event: unknown) => void),
          objectStoreNames: {
            contains: (storeName: string) => rec.stores.has(storeName),
          },
          createObjectStore(storeName: string) {
            if (!rec.stores.has(storeName)) rec.stores.set(storeName, new Map());
            return {};
          },
          transaction(storeName: string, _mode?: string) {
            if (conn.closed) {
              throw new DOMException(
                "Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing.",
                "InvalidStateError"
              );
            }
            const rows = rec.stores.get(storeName);
            if (!rows) throw notFound(storeName);
            const tx: any = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore() {
                return {
                  transaction: tx,
                  get(key: string) {
                    const getReq: any = {
                      result: undefined,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    later(() => {
                      getReq.result = rows.has(key) ? rows.get(key) : undefined;
                      getReq.onsuccess?.({ target: getReq });
                    });
                    return getReq;
                  },
                  put(value: unknown, key: string) {
                    const putReq: any = {
                      result: undefined,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    later(() => {
                      if (options?.failWrite) {
                        // As Chrome does when the storage is full: the put works
                        putReq.onsuccess?.({ target: putReq });
                        tx.error = new DOMException("full", "QuotaExceededError");
                        tx.onabort?.({ target: tx });
                        return;
                      }
                      rows.set(key, value);
                      putReq.result = key;
                      putReq.onsuccess?.({ target: putReq });
                      tx.oncomplete?.({ target: tx });
                    });
                    return putReq;
                  },
                };
              },
            };
            return tx;
          },
          close() {
            conn.closed = true;
            const waiters = blockedWaiters.splice(0);
            for (const waiter of waiters) later(waiter);
          },
        };

        conn.db = db;
        rec.connections.push(conn);
        openConnections.push(conn);
        req.result = db;
        if (needsUpgrade) req.onupgradeneeded?.({ target: req });
        finish();
        req.onsuccess?.({ target: req });
      };

      later(() => {
        if (options?.blocked) {
          req.onblocked?.({ target: req });
          return;
        }
        if (options?.failOpen) {
          finish(storedError);
          req.onerror?.({ target: req });
          return;
        }
        completeOpen();
      });

      return req;
    },
    _databases: databases,
    _connections: openConnections,
    seed(dbName: string, storeName: string, version = 1) {
      let rec = databases.get(dbName);
      if (!rec) {
        rec = { version, stores: new Map(), connections: [] };
        databases.set(dbName, rec);
      } else if (version > rec.version) {
        rec.version = version;
      }
      if (!rec.stores.has(storeName)) rec.stores.set(storeName, new Map());
    },
    version(dbName: string) {
      return databases.get(dbName)?.version;
    },
    read(dbName: string, storeName: string, key: string) {
      return databases.get(dbName)?.stores.get(storeName)?.get(key);
    },
    write(dbName: string, storeName: string, key: string, value: unknown) {
      const rows = databases.get(dbName)?.stores.get(storeName);
      if (!rows) throw notFound(storeName);
      rows.set(key, value);
    },
  };

  return factory;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await wait(0);
};

describe("jods/persist/indexeddb", () => {
  let idb: ReturnType<typeof createMemoryIndexedDB>;
  let descriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    descriptor = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    idb = createMemoryIndexedDB();
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      writable: true,
      value: idb,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    sessionStorage.clear();
    if (descriptor) Object.defineProperty(globalThis, "indexedDB", descriptor);
    else delete (globalThis as any).indexedDB;
  });

  const seedWrite = (
    dbName: string,
    storeName: string,
    key: string,
    value: unknown,
    version = 1
  ) => {
    idb.seed(dbName, storeName, version);
    idb.write(dbName, storeName, key, value);
  };

  it("round-trips store state with a positional key", async () => {
    seedWrite("jods", "persist", "todos", JSON.stringify({ count: 4, label: "saved" }));
    const testStore = store({ count: 0, label: "init" });

    const stop = await persist(testStore, "todos", { debounceMs: 0 });
    jodsFlush();
    expect(testStore.count).toBe(4);
    expect(testStore.label).toBe("saved");

    testStore.count = 9;
    await wait(10);
    expect(JSON.parse(idb.read("jods", "persist", "todos") as string)).toMatchObject({
      count: 9,
      label: "saved",
    });
    stop();
  });

  it("accepts an options object and defaults key, dbName, and storeName", async () => {
    seedWrite("jods", "persist", "jods", JSON.stringify({ count: 3 }));
    const testStore = store({ count: 0 });

    const stop = await persist(testStore, { debounceMs: 0 });
    jodsFlush();
    expect(testStore.count).toBe(3);

    testStore.count = 8;
    await wait(10);
    expect(JSON.parse(idb.read("jods", "persist", "jods") as string).count).toBe(8);
    stop();
  });

  it.each([
    ["cut-off JSON", '{"count":4', {}],
    [
      "a throwing migrate",
      '{"count":4,"version":1}',
      {
        version: 2,
        migrate: () => {
          throw new Error("boom");
        },
      },
    ],
  ])("backs up the stored value after %s", async (_name, raw, options) => {
    seedWrite("jods", "persist", "k", raw);
    const testStore = store({ count: 0 });
    const stop = await persist(testStore, "k", { debounceMs: 0, ...options });
    await wait(10);
    expect(idb.read("jods", "persist", "k")).toBe(raw);

    testStore.count = 9;
    await wait(10);
    testStore.count = 10;
    await wait(10);
    const saved = JSON.parse(idb.read("jods", "persist", "k") as string);
    jodsFlush();
    expect(saved.count).toBe(10);
    expect(idb.read("jods", "persist", "k.backup")).toBe(raw);
    expect(idb.read("jods", "persist", "k.backup2")).toBeUndefined();
    stop();

    // It cannot be loaded a second time: the first backup stays, and there is one more
    const good = idb.read("jods", "persist", "k") as string;
    seedWrite("jods", "persist", "k", good.slice(0, -1));
    const again = store({ count: 0 });
    const stopAgain = await persist(again, "k", { debounceMs: 0 });
    await wait(10);
    again.count = 1;
    await wait(10);
    expect(JSON.parse(idb.read("jods", "persist", "k") as string).count).toBe(1);
    expect(idb.read("jods", "persist", "k.backup")).toBe(raw);
    expect(idb.read("jods", "persist", "k.backup2")).toBe(good.slice(0, -1));
    stopAgain();
  });

  it("uses options.key, dbName, and storeName when provided", async () => {
    seedWrite("app-db", "state", "custom", JSON.stringify({ count: 11 }));
    const testStore = store({ count: 0 });
    await persist(testStore, {
      key: "custom",
      dbName: "app-db",
      storeName: "state",
    });
    expect(testStore.count).toBe(11);
  });

  it("resolves to a no-op when indexedDB is undefined (SSR)", async () => {
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: undefined,
    });
    const testStore = store({ count: 1 });
    const stop = await persist(testStore, "ssr");
    jodsFlush();
    expect(stop).toEqual(expect.any(Function));
    expect(() => stop()).not.toThrow();
    testStore.count = 2;
    jodsFlush();
    expect(testStore.count).toBe(2);
  });

  it("resolves to a no-op when the indexedDB getter throws", async () => {
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    const testStore = store({ count: 1 });
    const stop = await persist(testStore, "blocked");
    jodsFlush();
    expect(stop).toEqual(expect.any(Function));
    expect(() => stop()).not.toThrow();
  });

  it("resolves to a no-op when indexedDB.open fails", async () => {
    idb = createMemoryIndexedDB({ failOpen: true });
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: idb,
    });
    const testStore = store({ count: 1 });
    await expect(persist(testStore, "fail-open")).resolves.toEqual(
      expect.any(Function)
    );
    const stop = await persist(testStore, "fail-open");
    jodsFlush();
    expect(() => stop()).not.toThrow();
    expect(testStore.count).toBe(1);
  });

  it("waits for a blocked upgrade until the other connection closes", async () => {
    const blocker = await new Promise<any>((resolve, reject) => {
      const req = idb.open("blocked-db");
      req.onupgradeneeded = () => {
        req.result.createObjectStore("hold");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    const testStore = store({ count: 1 });
    const pending = persist(testStore, "blocked-open", {
      dbName: "blocked-db",
      storeName: "persist",
      debounceMs: 0,
    });
    await wait(10);
    blocker.close();
    const stop = await pending;
    jodsFlush();
    expect(stop).toEqual(expect.any(Function));
    testStore.count = 4;
    await wait(10);
    expect(JSON.parse(idb.read("blocked-db", "persist", "blocked-open") as string).count).toBe(
      4
    );
    stop();
  });

  it("skips top-level computed() properties on save and load", async () => {
    const testStore = store({
      count: 1,
      doubled: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });

    const stop = await persist(testStore, "computed-idb", { debounceMs: 0 });
    testStore.count = 5;
    await wait(10);

    const saved = JSON.parse(idb.read("jods", "persist", "computed-idb") as string);
    jodsFlush();
    expect(saved).toEqual({ count: 5 });
    expect(saved).not.toHaveProperty("doubled");
    stop();
    await flush();

    idb.write(
      "jods",
      "persist",
      "computed-idb",
      JSON.stringify({ count: 10, doubled: 20, label: "x" })
    );
    const reload = store({
      count: 1,
      doubled: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    await expect(persist(reload, "computed-idb")).resolves.toEqual(
      expect.any(Function)
    );
    expect(reload.count).toBe(10);
    expect(reload.doubled).toBe(20);
  });

  it("debounces saves and flushes a pending save on unsubscribe", async () => {
    const testStore = store({ count: 0 });
    const stop = await persist(testStore, "debounce", { debounceMs: 100 });
    vi.useFakeTimers();

    testStore.count = 1;
    jodsFlush();
    testStore.count = 2;
    jodsFlush();
    expect(idb.read("jods", "persist", "debounce")).toBeUndefined();

    await vi.advanceTimersByTimeAsync(99);
    expect(idb.read("jods", "persist", "debounce")).toBeUndefined();

    await vi.advanceTimersByTimeAsync(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(JSON.parse(idb.read("jods", "persist", "debounce") as string).count).toBe(
      2
    );

    testStore.count = 3;
    jodsFlush();
    stop();
    jodsFlush();
    await Promise.resolve();
    await Promise.resolve();
    expect(JSON.parse(idb.read("jods", "persist", "debounce") as string).count).toBe(
      3
    );

    testStore.count = 4;
    jodsFlush();
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await Promise.resolve();
    expect(JSON.parse(idb.read("jods", "persist", "debounce") as string).count).toBe(
      3
    );
  });

  it("saves immediately when debounceMs is 0", async () => {
    const testStore = store({ count: 0 });
    const stop = await persist(testStore, "immediate", { debounceMs: 0 });
    testStore.count = 6;
    await wait(10);
    expect(JSON.parse(idb.read("jods", "persist", "immediate") as string).count).toBe(
      6
    );
    stop();
  });

  it("filters top-level keys with include and exclude", async () => {
    seedWrite(
      "jods",
      "persist",
      "filter",
      JSON.stringify({ keep: 1, drop: 2, extra: 3, secret: 4 })
    );
    const testStore = store({ keep: 0, drop: 0, extra: 0, secret: 0 });
    const stop = await persist(testStore, "filter", {
      include: ["keep", "drop", "secret"],
      exclude: ["secret"],
      debounceMs: 0,
    });

    jodsFlush();
    expect(testStore.keep).toBe(1);
    expect(testStore.drop).toBe(2);
    expect(testStore.extra).toBe(0);
    expect(testStore.secret).toBe(0);

    testStore.keep = 9;
    testStore.drop = 8;
    testStore.extra = 7;
    testStore.secret = 6;
    await wait(10);

    expect(JSON.parse(idb.read("jods", "persist", "filter") as string)).toEqual({
      keep: 9,
      drop: 8,
    });
    stop();
  });

  it("loads matching versions and migrates mismatched versions", async () => {
    seedWrite("jods", "persist", "ver-match", JSON.stringify({ count: 5, version: 2 }));
    const matched = store({ count: 0 });
    await persist(matched, "ver-match", { version: 2 });
    expect(matched.count).toBe(5);

    seedWrite(
      "jods",
      "persist",
      "ver-migrate",
      JSON.stringify({ oldCount: 12, version: 1 })
    );
    const migrated = store({ count: 0 });
    await persist(migrated, "ver-migrate", {
      version: 2,
      migrate: (stored) => ({ count: stored.oldCount, version: 2 }),
    });
    expect(migrated.count).toBe(12);

    seedWrite("jods", "persist", "ver-skip", JSON.stringify({ count: 99, version: 1 }));
    const skipped = store({ count: 0 });
    await persist(skipped, "ver-skip", { version: 2 });
    expect(skipped.count).toBe(0);
  });

  it("ignores corrupt JSON, null, primitives, and arrays", async () => {
    const cases = ["{bad", "null", "42", '"text"', "[1,2]"];
    idb.seed("jods", "persist");
    for (const raw of cases) {
      idb.write("jods", "persist", "bad", raw);
      const testStore = store({ count: 1 });
      await expect(persist(testStore, "bad")).resolves.toEqual(expect.any(Function));
      expect(testStore.count).toBe(1);
    }

    seedWrite("jods", "persist", "bad-null", null);
    const nullStore = store({ count: 1 });
    await persist(nullStore, "bad-null");
    expect(nullStore.count).toBe(1);

    seedWrite("jods", "persist", "bad-prim", 42);
    const primStore = store({ count: 1 });
    await persist(primStore, "bad-prim");
    expect(primStore.count).toBe(1);
  });

  const use = (options: Parameters<typeof createMemoryIndexedDB>[0]) => {
    idb = createMemoryIndexedDB(options);
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: idb,
    });
    return vi.spyOn(console, "error").mockImplementation(() => {});
  };

  it("calls onError at each save that fails, as with a full storage (#497)", async () => {
    const disk = { failWrite: true };
    const error = use(disk);
    const onError = vi.fn();
    const s = store({ n: 0 });
    const stop = await persist(s, "full", { debounceMs: 0, onError });
    for (s.n = 1; s.n < 3; s.n++) await wait(5);
    jodsFlush();
    expect(onError.mock.calls.map(([err]) => err.name)).toEqual([
      "QuotaExceededError",
      "QuotaExceededError",
    ]);

    disk.failWrite = false;
    s.n = 9;
    await wait(5);
    stop();
    jodsFlush();
    expect(JSON.parse(idb.read("jods", "persist", "full") as string).n).toBe(9);
    expect(onError).toHaveBeenCalledTimes(2);
    expect(error).not.toHaveBeenCalled();
  });

  it("without onError, a save that fails goes to the console once (#497)", async () => {
    const error = use({ failWrite: true });
    const s: any = store({ n: 0 });
    const stop = await persist(s, "full", { debounceMs: 0 });
    for (s.n = 1; s.n < 4; s.n++) await wait(5);
    stop();
    jodsFlush();
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0][0]).toMatchObject({ name: "QuotaExceededError" });

    const cyclic: any = store({ n: 0 });
    cyclic.self = cyclic;
    const stopCyclic = await persist(cyclic, "cycle", { debounceMs: 0 });
    cyclic.n = 1;
    await wait(5);
    stopCyclic();
    jodsFlush();
    expect(error).toHaveBeenCalledTimes(2);
  });

  it("calls onError when the browser refuses to open the database again (#497)", async () => {
    const disk = { failOpen: false };
    use(disk);
    const onError = vi.fn();
    const s = store({ n: 0 });
    const stop = await persist(s, "k", { debounceMs: 0, onError });
    disk.failOpen = true;
    idb._connections[0].db.onversionchange(); // jods closes, and opens again to save
    s.n = 1;
    await wait(5);
    stop();
    jodsFlush();
    expect(onError.mock.calls).toEqual([[new Error("open failed")]]);
  });

  it("says nothing when IndexedDB is refused at the start, or when all is well", async () => {
    const disk = { failOpen: true };
    const error = use(disk);
    const onError = vi.fn();
    const s = store({ n: 0 });
    (await persist(s, "k", { debounceMs: 0, onError }))();
    disk.failOpen = false;
    const stop = await persist(s, "k", { debounceMs: 0, onError });
    s.n = 1;
    await wait(5);
    stop();
    jodsFlush();
    expect(onError).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it("tells about data that could not be loaded, and still about the save after it (#497)", async () => {
    const error = use({ failWrite: true });
    idb.seed("jods", "persist");
    idb.write("jods", "persist", "k", '{"n":7');
    const s = store({ n: 0 });
    const stop = await persist(s, "k", { debounceMs: 0 });
    jodsFlush();
    expect(error.mock.calls).toEqual([[expect.any(SyntaxError)]]);
    s.n = 1;
    await wait(5);
    stop();
    jodsFlush();
    expect(error).toHaveBeenCalledTimes(2);
  });

  it("does not mutate prototypes when loading __proto__, constructor, or prototype", async () => {
    seedWrite(
      "jods",
      "persist",
      "unsafe",
      '{"__proto__": {"polluted": true}, "constructor": {"polluted": true}, "prototype": {"polluted": true}, "count": 4}'
    );
    const testStore = store({ count: 0 });
    await persist(testStore, "unsafe");

    expect(testStore.count).toBe(4);
    expect(Object.getPrototypeOf(testStore)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    expect((testStore as any).prototype).toBeUndefined();
  });

  it("keeps nested object computed() live after load", async () => {
    seedWrite(
      "jods",
      "persist",
      "nested-computed",
      JSON.stringify({ nested: { v: 5, dbl: 999 } })
    );
    const testStore = store({ nested: { v: 1 } });
    (testStore.nested as any).dbl = computed(() => testStore.nested.v * 2);

    await persist(testStore, "nested-computed");

    expect(testStore.nested.v).toBe(5);
    expect((testStore.nested as any).dbl).toBe(10);
    testStore.nested.v = 7;
    jodsFlush();
    expect((testStore.nested as any).dbl).toBe(14);
  });

  it("keeps array-item computed() live after load", async () => {
    seedWrite(
      "jods",
      "persist",
      "array-computed",
      JSON.stringify({ items: [{ v: 5, dbl: 999 }] })
    );
    const testStore = store({ items: [{ v: 1 }] });
    (testStore.items[0] as any).dbl = computed(() => testStore.items[0].v * 2);

    await persist(testStore, "array-computed");

    expect(testStore.items[0].v).toBe(5);
    expect((testStore.items[0] as any).dbl).toBe(10);
    testStore.items[0].v = 8;
    jodsFlush();
    expect((testStore.items[0] as any).dbl).toBe(16);
  });

  it("skips nested __proto__, constructor, and prototype keys while merging", async () => {
    seedWrite(
      "jods",
      "persist",
      "nested-unsafe",
      JSON.stringify({
        nested: JSON.parse(
          '{"__proto__": {"polluted": true}, "constructor": {"polluted": true}, "prototype": {"polluted": true}, "v": 5}'
        ),
        items: [
          JSON.parse(
            '{"__proto__": {"polluted": true}, "constructor": {"polluted": true}, "v": 3}'
          ),
        ],
      })
    );
    const testStore = store({ nested: { v: 1 }, items: [{ v: 0 }] });
    await persist(testStore, "nested-unsafe");

    expect(testStore.nested.v).toBe(5);
    expect(testStore.items[0].v).toBe(3);
    expect(Object.getPrototypeOf(testStore.nested)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(testStore.items[0])).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    expect((testStore.nested as any).prototype).toBeUndefined();
  });

  it("persists a store version key when options.version is unset", async () => {
    seedWrite(
      "jods",
      "persist",
      "own-version",
      JSON.stringify({ count: 4, version: 9 })
    );
    const testStore = store({ count: 0, version: 1 });
    const stop = await persist(testStore, "own-version", { debounceMs: 0 });

    jodsFlush();
    expect(testStore.count).toBe(4);
    expect(testStore.version).toBe(9);

    testStore.count = 5;
    testStore.version = 3;
    await wait(10);
    expect(JSON.parse(idb.read("jods", "persist", "own-version") as string)).toEqual({
      count: 5,
      version: 3,
    });
    stop();
  });

  it("persists a store version key with include when options.version is unset", async () => {
    seedWrite(
      "jods",
      "persist",
      "own-version-include",
      JSON.stringify({ count: 4, version: 9, extra: 1 })
    );
    const testStore = store({ count: 0, version: 1, extra: 0 });
    const stop = await persist(testStore, "own-version-include", {
      include: ["version"],
      debounceMs: 0,
    });

    jodsFlush();
    expect(testStore.count).toBe(0);
    expect(testStore.version).toBe(9);
    expect(testStore.extra).toBe(0);

    testStore.version = 6;
    testStore.count = 8;
    await wait(10);
    expect(
      JSON.parse(idb.read("jods", "persist", "own-version-include") as string)
    ).toEqual({ version: 6 });
    stop();
  });

  it("loads and saves two persist calls that share a dbName with different storeNames", async () => {
    seedWrite("shared-db", "alpha", "a", JSON.stringify({ n: 1 }));
    seedWrite("shared-db", "beta", "b", JSON.stringify({ n: 2 }));

    const alpha = store({ n: 0 });
    const beta = store({ n: 0 });
    const stopAlpha = await persist(alpha, "a", {
      dbName: "shared-db",
      storeName: "alpha",
      debounceMs: 0,
    });
    const stopBeta = await persist(beta, "b", {
      dbName: "shared-db",
      storeName: "beta",
      debounceMs: 0,
    });

    jodsFlush();
    expect(alpha.n).toBe(1);
    expect(beta.n).toBe(2);

    alpha.n = 3;
    beta.n = 4;
    await wait(10);
    expect(JSON.parse(idb.read("shared-db", "alpha", "a") as string).n).toBe(3);
    expect(JSON.parse(idb.read("shared-db", "beta", "b") as string).n).toBe(4);
    stopAlpha();
    stopBeta();
  });

  it("creates a second object store when persist shares a dbName", async () => {
    const alpha = store({ n: 1 });
    const beta = store({ n: 2 });
    const stopAlpha = await persist(alpha, "a", {
      dbName: "shared-new",
      storeName: "alpha",
      debounceMs: 0,
    });
    const stopBeta = await persist(beta, "b", {
      dbName: "shared-new",
      storeName: "beta",
      debounceMs: 0,
    });

    alpha.n = 5;
    beta.n = 6;
    await wait(10);
    expect(JSON.parse(idb.read("shared-new", "alpha", "a") as string).n).toBe(5);
    expect(JSON.parse(idb.read("shared-new", "beta", "b") as string).n).toBe(6);
    expect(idb.version("shared-new")).toBe(2);
    stopAlpha();
    stopBeta();

    const reloadAlpha = store({ n: 0 });
    const reloadBeta = store({ n: 0 });
    await persist(reloadAlpha, "a", { dbName: "shared-new", storeName: "alpha" });
    await persist(reloadBeta, "b", { dbName: "shared-new", storeName: "beta" });
    expect(reloadAlpha.n).toBe(5);
    expect(reloadBeta.n).toBe(6);
  });

  it("opens a pre-existing database at version >= 2 with an existing storeName", async () => {
    seedWrite(
      "v2-db",
      "persist",
      "existing",
      JSON.stringify({ count: 7 }),
      2
    );
    const testStore = store({ count: 0 });
    const stop = await persist(testStore, "existing", {
      dbName: "v2-db",
      debounceMs: 0,
    });

    jodsFlush();
    expect(testStore.count).toBe(7);
    expect(idb.version("v2-db")).toBe(2);

    testStore.count = 11;
    await wait(10);
    expect(JSON.parse(idb.read("v2-db", "persist", "existing") as string).count).toBe(
      11
    );
    stop();
  });

  it("upgrades a pre-existing database at version >= 2 when the storeName is missing", async () => {
    idb.seed("v2-upgrade", "other", 2);
    const testStore = store({ count: 0 });
    const stop = await persist(testStore, "fresh", {
      dbName: "v2-upgrade",
      storeName: "persist",
      debounceMs: 0,
    });

    jodsFlush();
    expect(idb.version("v2-upgrade")).toBe(3);
    testStore.count = 8;
    await wait(10);
    expect(JSON.parse(idb.read("v2-upgrade", "persist", "fresh") as string).count).toBe(
      8
    );
    stop();

    const reload = store({ count: 0 });
    await persist(reload, "fresh", {
      dbName: "v2-upgrade",
      storeName: "persist",
    });
    expect(reload.count).toBe(8);
    expect(idb.version("v2-upgrade")).toBe(3);
  });
});

const requestToPromise = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

async function seedFakeDb(
  factory: IDBFactory,
  dbName: string,
  version: number,
  stores: Record<string, Record<string, unknown>>
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(dbName, version);
    req.onupgradeneeded = () => {
      for (const storeName of Object.keys(stores)) {
        if (!req.result.objectStoreNames.contains(storeName)) {
          req.result.createObjectStore(storeName);
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  for (const [storeName, rows] of Object.entries(stores)) {
    const tx = db.transaction(storeName, "readwrite");
    for (const [key, value] of Object.entries(rows)) {
      tx.objectStore(storeName).put(value, key);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
  db.close();
}

async function readFake(
  factory: IDBFactory,
  dbName: string,
  storeName: string,
  key: string
) {
  const db = await requestToPromise(factory.open(dbName));
  try {
    return await requestToPromise(db.transaction(storeName).objectStore(storeName).get(key));
  } finally {
    db.close();
  }
}

describe("jods/persist/indexeddb with fake-indexeddb", () => {
  let factory: IDBFactory;
  let descriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    descriptor = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
    factory = new IDBFactory();
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      writable: true,
      value: factory,
    });
  });

  afterEach(() => {
    sessionStorage.clear();
    if (descriptor) Object.defineProperty(globalThis, "indexedDB", descriptor);
    else delete (globalThis as any).indexedDB;
  });

  it("upgrades while the first persist stays active and both keep saving", async () => {
    await seedFakeDb(factory, "shared", 1, {
      alpha: { ka: JSON.stringify({ n: 1 }) },
    });
    const a = store({ n: 0 });
    const b = store({ n: 0 });
    const stopA = await persist(a, "ka", {
      dbName: "shared",
      storeName: "alpha",
      debounceMs: 0,
    });
    const stopB = await persist(b, "kb", {
      dbName: "shared",
      storeName: "beta",
      debounceMs: 0,
    });

    jodsFlush();
    expect(a.n).toBe(1);
    a.n = 3;
    b.n = 4;
    await wait(20);
    expect(JSON.parse((await readFake(factory, "shared", "alpha", "ka")) as string).n).toBe(
      3
    );
    expect(JSON.parse((await readFake(factory, "shared", "beta", "kb")) as string).n).toBe(
      4
    );
    stopA();
    stopB();
  });

  it("resolves concurrent persist calls on the same dbName with different stores", async () => {
    const a = store({ n: 1 });
    const b = store({ n: 2 });
    const [stopA, stopB] = await Promise.all([
      persist(a, "k1", { dbName: "conc", storeName: "one", debounceMs: 0 }),
      persist(b, "k2", { dbName: "conc", storeName: "two", debounceMs: 0 }),
    ]);

    a.n = 5;
    b.n = 6;
    await wait(20);
    expect(JSON.parse((await readFake(factory, "conc", "one", "k1")) as string).n).toBe(5);
    expect(JSON.parse((await readFake(factory, "conc", "two", "k2")) as string).n).toBe(6);
    stopA();
    stopB();

    const reloadA = store({ n: 0 });
    const reloadB = store({ n: 0 });
    await persist(reloadA, "k1", { dbName: "conc", storeName: "one" });
    await persist(reloadB, "k2", { dbName: "conc", storeName: "two" });
    expect(reloadA.n).toBe(5);
    expect(reloadB.n).toBe(6);
  });

  it("adds a store on a v2 database while another persist stays active", async () => {
    await seedFakeDb(factory, "v2-live", 2, {
      existing: { keep: JSON.stringify({ count: 7 }) },
    });
    const first = store({ count: 0 });
    const second = store({ count: 0 });
    const stopFirst = await persist(first, "keep", {
      dbName: "v2-live",
      storeName: "existing",
      debounceMs: 0,
    });
    const stopSecond = await persist(second, "added-key", {
      dbName: "v2-live",
      storeName: "added",
      debounceMs: 0,
    });

    jodsFlush();
    expect(first.count).toBe(7);
    first.count = 8;
    second.count = 9;
    await wait(20);
    expect(
      JSON.parse((await readFake(factory, "v2-live", "existing", "keep")) as string).count
    ).toBe(8);
    expect(
      JSON.parse((await readFake(factory, "v2-live", "added", "added-key")) as string)
        .count
    ).toBe(9);
    stopFirst();
    stopSecond();
  });
});
