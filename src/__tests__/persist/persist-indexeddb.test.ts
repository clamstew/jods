import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { persist } from "../../persist/indexeddb";

type RowMap = Map<string, unknown>;
type MemoryDb = { version: number; stores: Map<string, RowMap> };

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
  const openConnections: Array<{ closed: boolean }> = [];

  const later = (fn: () => void) => {
    queueMicrotask(fn);
  };

  const factory = {
    open(name: string, version?: number) {
      const req: any = {
        result: undefined,
        error: options?.failOpen ? new Error("open failed") : null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      later(() => {
        if (options?.blocked) {
          req.onblocked?.({ target: req });
          return;
        }
        if (options?.failOpen) {
          req.onerror?.({ target: req });
          return;
        }

        const existing = databases.get(name);
        const currentVersion = existing?.version ?? 0;
        if (version != null && currentVersion > 0 && version < currentVersion) {
          req.error = new DOMException(
            "The requested version is less than the existing version.",
            "VersionError"
          );
          req.onerror?.({ target: req });
          return;
        }

        const created = !existing;
        const rec = existing ?? { version: version ?? 1, stores: new Map() };
        databases.set(name, rec);
        const needsUpgrade =
          created || (version != null && version > currentVersion);
        if (needsUpgrade) rec.version = version ?? rec.version;

        const db = {
          version: rec.version,
          objectStoreNames: {
            contains: (storeName: string) => rec.stores.has(storeName),
          },
          createObjectStore(storeName: string) {
            if (!rec.stores.has(storeName)) rec.stores.set(storeName, new Map());
            return {};
          },
          transaction(storeName: string, _mode?: string) {
            const rows = rec.stores.get(storeName);
            if (!rows) throw notFound(storeName);
            const tx: any = {
              error: null,
              oncomplete: null,
              onerror: null,
              objectStore() {
                return {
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
                      error: options?.failWrite
                        ? new DOMException("quota", "QuotaExceededError")
                        : null,
                      onsuccess: null,
                      onerror: null,
                    };
                    later(() => {
                      if (options?.failWrite) {
                        putReq.onerror?.({ target: putReq });
                        tx.onerror?.({ target: tx });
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
          },
        };

        const conn = { closed: false };
        openConnections.push(conn);
        req.result = db;
        if (needsUpgrade) req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      });

      return req;
    },
    _databases: databases,
    _connections: openConnections,
    seed(dbName: string, storeName: string, version = 1) {
      let rec = databases.get(dbName);
      if (!rec) {
        rec = { version, stores: new Map() };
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
    expect(testStore.count).toBe(3);

    testStore.count = 8;
    await wait(10);
    expect(JSON.parse(idb.read("jods", "persist", "jods") as string).count).toBe(8);
    stop();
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
    expect(stop).toEqual(expect.any(Function));
    expect(() => stop()).not.toThrow();
    testStore.count = 2;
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
    expect(() => stop()).not.toThrow();
    expect(testStore.count).toBe(1);
  });

  it("resolves to a no-op when indexedDB.open is blocked", async () => {
    idb = createMemoryIndexedDB({ blocked: true });
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: idb,
    });
    const testStore = store({ count: 1 });
    const stop = await persist(testStore, "blocked-open");
    expect(stop).toEqual(expect.any(Function));
    expect(() => stop()).not.toThrow();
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
    testStore.count = 2;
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
    stop();
    await Promise.resolve();
    await Promise.resolve();
    expect(JSON.parse(idb.read("jods", "persist", "debounce") as string).count).toBe(
      3
    );

    testStore.count = 4;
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

  it("swallows quota, transaction, and serialization errors", async () => {
    idb = createMemoryIndexedDB({ failWrite: true });
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: idb,
    });
    const testStore = store({ count: 0 });
    const stop = await persist(testStore, "quota", { debounceMs: 0 });
    expect(() => {
      testStore.count = 1;
    }).not.toThrow();
    await wait(10);
    stop();

    const cyclic: any = store({ count: 0 });
    cyclic.self = cyclic;
    const stopCyclic = await persist(cyclic, "cycle", { debounceMs: 0 });
    expect(() => {
      cyclic.count = 1;
    }).not.toThrow();
    await wait(10);
    stopCyclic();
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
