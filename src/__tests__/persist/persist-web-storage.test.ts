import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { persist as persistLocal } from "../../persist/local";
import { persist as persistSession } from "../../persist/session";
import { flush } from "../../index";

type PersistFn = typeof persistLocal;

const entries: Array<{
  name: string;
  persist: PersistFn;
  storage: Storage;
  globalKey: "localStorage" | "sessionStorage";
}> = [
  {
    name: "jods/persist/local",
    persist: persistLocal,
    storage: localStorage,
    globalKey: "localStorage",
  },
  {
    name: "jods/persist/session",
    persist: persistSession,
    storage: sessionStorage,
    globalKey: "sessionStorage",
  },
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each(entries)("$name", ({ persist, storage, globalKey }) => {
  it("round-trips store state with a positional key", async () => {
    storage.setItem("todos", JSON.stringify({ count: 4, label: "saved" }));
    const testStore = store({ count: 0, label: "init" });

    const stop = persist(testStore, "todos", { debounceMs: 0 });
    flush();
    expect(testStore.count).toBe(4);
    expect(testStore.label).toBe("saved");

    testStore.count = 9;
    await wait(10);
    expect(JSON.parse(storage.getItem("todos") as string)).toMatchObject({
      count: 9,
      label: "saved",
    });
    stop();
  });

  it("accepts an options object and defaults the key to jods", async () => {
    storage.setItem("jods", JSON.stringify({ count: 3 }));
    const testStore = store({ count: 0 });

    const stop = persist(testStore, { debounceMs: 0 });
    flush();
    expect(testStore.count).toBe(3);

    testStore.count = 8;
    await wait(10);
    expect(JSON.parse(storage.getItem("jods") as string).count).toBe(8);
    stop();
  });

  it("uses options.key when no positional key is passed", () => {
    storage.setItem("custom", JSON.stringify({ count: 11 }));
    const testStore = store({ count: 0 });
    persist(testStore, { key: "custom" });
    flush();
    expect(testStore.count).toBe(11);
  });

  it("returns a no-op when storage is undefined (SSR)", () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, globalKey);
    Object.defineProperty(globalThis, globalKey, {
      configurable: true,
      value: undefined,
    });
    try {
      const testStore = store({ count: 1 });
      const stop = persist(testStore, "ssr");
      flush();
      expect(stop).toEqual(expect.any(Function));
      expect(() => stop()).not.toThrow();
      testStore.count = 2;
      flush();
      expect(testStore.count).toBe(2);
    } finally {
      if (descriptor) Object.defineProperty(globalThis, globalKey, descriptor);
    }
  });

  it("returns a no-op when the storage getter throws", () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, globalKey);
    Object.defineProperty(globalThis, globalKey, {
      configurable: true,
      get() {
        throw new Error("blocked");
      },
    });
    try {
      const testStore = store({ count: 1 });
      const stop = persist(testStore, "blocked");
      flush();
      expect(stop).toEqual(expect.any(Function));
      expect(() => stop()).not.toThrow();
    } finally {
      if (descriptor) Object.defineProperty(globalThis, globalKey, descriptor);
    }
  });

  it("skips top-level computed() properties on save and load", async () => {
    const testStore = store({
      count: 1,
      doubled: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });

    const stop = persist(testStore, "computed-web", { debounceMs: 0 });
    testStore.count = 5;
    await wait(10);

    const saved = JSON.parse(storage.getItem("computed-web") as string);
    flush();
    expect(saved).toEqual({ count: 5 });
    expect(saved).not.toHaveProperty("doubled");
    stop();

    storage.setItem(
      "computed-web",
      JSON.stringify({ count: 10, doubled: 20, label: "x" })
    );
    const reload = store({
      count: 1,
      doubled: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    expect(() => persist(reload, "computed-web")).not.toThrow();
    expect(reload.count).toBe(10);
    expect(reload.doubled).toBe(20);
  });

  it("debounces saves and flushes a pending save on unsubscribe", async () => {
    vi.useFakeTimers();
    const testStore = store({ count: 0 });
    const stop = persist(testStore, "debounce", { debounceMs: 100 });

    testStore.count = 1;
    flush();
    testStore.count = 2;
    flush();
    expect(storage.getItem("debounce")).toBeNull();

    await vi.advanceTimersByTimeAsync(99);
    expect(storage.getItem("debounce")).toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    expect(JSON.parse(storage.getItem("debounce") as string).count).toBe(2);

    testStore.count = 3;
    flush();
    stop();
    flush();
    expect(JSON.parse(storage.getItem("debounce") as string).count).toBe(3);

    testStore.count = 4;
    flush();
    await vi.advanceTimersByTimeAsync(200);
    expect(JSON.parse(storage.getItem("debounce") as string).count).toBe(3);
  });

  it("saves immediately when debounceMs is 0", async () => {
    const testStore = store({ count: 0 });
    const stop = persist(testStore, "immediate", { debounceMs: 0 });
    testStore.count = 6;
    await wait(10);
    expect(JSON.parse(storage.getItem("immediate") as string).count).toBe(6);
    stop();
  });

  it("filters top-level keys with include and exclude", async () => {
    storage.setItem(
      "filter",
      JSON.stringify({ keep: 1, drop: 2, extra: 3, secret: 4 })
    );
    const testStore = store({ keep: 0, drop: 0, extra: 0, secret: 0 });
    const stop = persist(testStore, "filter", {
      include: ["keep", "drop", "secret"],
      exclude: ["secret"],
      debounceMs: 0,
    });

    flush();
    expect(testStore.keep).toBe(1);
    expect(testStore.drop).toBe(2);
    expect(testStore.extra).toBe(0);
    expect(testStore.secret).toBe(0);

    testStore.keep = 9;
    testStore.drop = 8;
    testStore.extra = 7;
    testStore.secret = 6;
    await wait(10);

    expect(JSON.parse(storage.getItem("filter") as string)).toEqual({
      keep: 9,
      drop: 8,
    });
    stop();
  });

  it("loads matching versions and migrates mismatched versions", () => {
    storage.setItem(
      "ver-match",
      JSON.stringify({ count: 5, version: 2 })
    );
    const matched = store({ count: 0 });
    persist(matched, "ver-match", { version: 2 });
    flush();
    expect(matched.count).toBe(5);

    storage.setItem(
      "ver-migrate",
      JSON.stringify({ oldCount: 12, version: 1 })
    );
    const migrated = store({ count: 0 });
    persist(migrated, "ver-migrate", {
      version: 2,
      migrate: (stored) => ({ count: stored.oldCount, version: 2 }),
    });
    flush();
    expect(migrated.count).toBe(12);

    storage.setItem(
      "ver-skip",
      JSON.stringify({ count: 99, version: 1 })
    );
    const skipped = store({ count: 0 });
    persist(skipped, "ver-skip", { version: 2 });
    flush();
    expect(skipped.count).toBe(0);
  });

  it("ignores corrupt JSON, null, primitives, and arrays", () => {
    const cases = ["{bad", "null", "42", '"text"', "[1,2]"];
    for (const raw of cases) {
      storage.setItem("bad", raw);
      const testStore = store({ count: 1 });
      expect(() => persist(testStore, "bad")).not.toThrow();
      expect(testStore.count).toBe(1);
    }
  });

  it("swallows quota and serialization errors", async () => {
    const testStore = store({ count: 0 });
    const stop = persist(testStore, "quota", { debounceMs: 0 });
    vi.spyOn(storage, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    flush();
    expect(() => {
      testStore.count = 1;
    }).not.toThrow();
    await wait(10);
    stop();
  });

  it("does not mutate prototypes when loading __proto__, constructor, or prototype", () => {
    storage.setItem(
      "unsafe",
      '{"__proto__": {"polluted": true}, "constructor": {"polluted": true}, "prototype": {"polluted": true}, "count": 4}'
    );
    const testStore = store({ count: 0 });
    persist(testStore, "unsafe");

    flush();
    expect(testStore.count).toBe(4);
    expect(Object.getPrototypeOf(testStore)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    expect((testStore as any).prototype).toBeUndefined();
  });

  it("keeps nested object computed() live after load", () => {
    storage.setItem(
      "nested-computed",
      JSON.stringify({ nested: { v: 5, dbl: 999 } })
    );
    const testStore = store({ nested: { v: 1 } });
    (testStore.nested as any).dbl = computed(() => testStore.nested.v * 2);

    persist(testStore, "nested-computed");

    flush();
    expect(testStore.nested.v).toBe(5);
    expect((testStore.nested as any).dbl).toBe(10);
    testStore.nested.v = 7;
    flush();
    expect((testStore.nested as any).dbl).toBe(14);
  });

  it("keeps array-item computed() live after load", () => {
    storage.setItem(
      "array-computed",
      JSON.stringify({ items: [{ v: 5, dbl: 999 }] })
    );
    const testStore = store({ items: [{ v: 1 }] });
    (testStore.items[0] as any).dbl = computed(
      () => testStore.items[0].v * 2
    );

    persist(testStore, "array-computed");

    flush();
    expect(testStore.items[0].v).toBe(5);
    expect((testStore.items[0] as any).dbl).toBe(10);
    testStore.items[0].v = 8;
    flush();
    expect((testStore.items[0] as any).dbl).toBe(16);
  });

  it("skips nested __proto__, constructor, and prototype keys while merging", () => {
    storage.setItem(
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
    persist(testStore, "nested-unsafe");

    flush();
    expect(testStore.nested.v).toBe(5);
    expect(testStore.items[0].v).toBe(3);
    expect(Object.getPrototypeOf(testStore.nested)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(testStore.items[0])).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    expect((testStore.nested as any).prototype).toBeUndefined();
  });

  it("persists a store version key when options.version is unset", async () => {
    storage.setItem(
      "own-version",
      JSON.stringify({ count: 4, version: 9 })
    );
    const testStore = store({ count: 0, version: 1 });
    const stop = persist(testStore, "own-version", { debounceMs: 0 });

    flush();
    expect(testStore.count).toBe(4);
    expect(testStore.version).toBe(9);

    testStore.count = 5;
    testStore.version = 3;
    await wait(10);
    expect(JSON.parse(storage.getItem("own-version") as string)).toEqual({
      count: 5,
      version: 3,
    });
    stop();
  });

  it("persists a store version key with include when options.version is unset", async () => {
    storage.setItem(
      "own-version-include",
      JSON.stringify({ count: 4, version: 9, extra: 1 })
    );
    const testStore = store({ count: 0, version: 1, extra: 0 });
    const stop = persist(testStore, "own-version-include", {
      include: ["version"],
      debounceMs: 0,
    });

    flush();
    expect(testStore.count).toBe(0);
    expect(testStore.version).toBe(9);
    expect(testStore.extra).toBe(0);

    testStore.version = 6;
    testStore.count = 8;
    await wait(10);
    expect(JSON.parse(storage.getItem("own-version-include") as string)).toEqual(
      { version: 6 }
    );
    stop();
  });
});
