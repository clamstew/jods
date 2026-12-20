import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { persist } from "../../persist/indexeddb";

type RowMap = Map<string, unknown>;

function createMemoryIndexedDB(options?: {
  failOpen?: boolean;
  failWrite?: boolean;
  blocked?: boolean;
}) {
  const databases = new Map<string, Map<string, RowMap>>();
  const openConnections: Array<{ closed: boolean }> = [];

  const later = (fn: () => void) => {
    queueMicrotask(fn);
  };

  const factory = {
    open(name: string, _version?: number) {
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

        const stores = databases.get(name) ?? new Map<string, RowMap>();
        const created = !databases.has(name);
        databases.set(name, stores);

        const db = {
          objectStoreNames: {
            contains: (storeName: string) => stores.has(storeName),
          },
          createObjectStore(storeName: string) {
            if (!stores.has(storeName)) stores.set(storeName, new Map());
            return {};
          },
          transaction(storeName: string, _mode?: string) {
            const rows = stores.get(storeName);
            if (!rows) throw new Error(`missing object store ${storeName}`);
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
        if (created) req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      });

      return req;
    },
    _databases: databases,
    _connections: openConnections,
    read(dbName: string, storeName: string, key: string) {
      return databases.get(dbName)?.get(storeName)?.get(key);
    },
    write(dbName: string, storeName: string, key: string, value: unknown) {
      let stores = databases.get(dbName);
      if (!stores) {
        stores = new Map();
        databases.set(dbName, stores);
      }
      let rows = stores.get(storeName);
      if (!rows) {
        rows = new Map();
        stores.set(storeName, rows);
      }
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

  it("round-trips store state with a positional key", async () => {
    idb.write("jods", "persist", "todos", JSON.stringify({ count: 4, label: "saved" }));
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
    idb.write("jods", "persist", "jods", JSON.stringify({ count: 3 }));
    const testStore = store({ count: 0 });

    const stop = await persist(testStore, { debounceMs: 0 });
    expect(testStore.count).toBe(3);

    testStore.count = 8;
    await wait(10);
    expect(JSON.parse(idb.read("jods", "persist", "jods") as string).count).toBe(8);
    stop();
  });

  it("uses options.key, dbName, and storeName when provided", async () => {
    idb.write("app-db", "state", "custom", JSON.stringify({ count: 11 }));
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
    idb.write(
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
    idb.write("jods", "persist", "ver-match", JSON.stringify({ count: 5, version: 2 }));
    const matched = store({ count: 0 });
    await persist(matched, "ver-match", { version: 2 });
    expect(matched.count).toBe(5);

    idb.write(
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

    idb.write("jods", "persist", "ver-skip", JSON.stringify({ count: 99, version: 1 }));
    const skipped = store({ count: 0 });
    await persist(skipped, "ver-skip", { version: 2 });
    expect(skipped.count).toBe(0);
  });

  it("ignores corrupt JSON, null, primitives, and arrays", async () => {
    const cases = ["{bad", "null", "42", '"text"', "[1,2]"];
    for (const raw of cases) {
      idb.write("jods", "persist", "bad", raw);
      const testStore = store({ count: 1 });
      await expect(persist(testStore, "bad")).resolves.toEqual(expect.any(Function));
      expect(testStore.count).toBe(1);
    }

    idb.write("jods", "persist", "bad-null", null);
    const nullStore = store({ count: 1 });
    await persist(nullStore, "bad-null");
    expect(nullStore.count).toBe(1);

    idb.write("jods", "persist", "bad-prim", 42);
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
    idb.write(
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
    idb.write(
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
    idb.write(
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
    idb.write(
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
    idb.write(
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
    idb.write(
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
});
