import { describe, it, expect, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { json } from "../../json";
import { isPersisted, getPersistMeta } from "../../persist";
import { persist } from "../../test/withFilter";
import { flush } from "../../index";

const createMockStorage = () => {
  const storage: {
    data: Record<string, string>;
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
  } = {
    data: {} as Record<string, string>,
    getItem: vi.fn((key: string) => storage.data[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      storage.data[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete storage.data[key];
    }),
  };
  return storage;
};

const waitForSave = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("persist metadata and computed()", () => {
  describe("metadata leak", () => {
    it("does not write Symbol() onto the store or into snapshots", () => {
      const mockStorage = createMockStorage();
      const testStore = store({ count: 1, label: "ok" });

      persist(mockStorage, testStore, { key: "meta-leak" });

      flush();
      expect(isPersisted(testStore)).toBe(true);
      expect(getPersistMeta(testStore)).toEqual({
        key: "meta-leak",
        storage: mockStorage,
      });
      expect(Object.keys(testStore)).not.toContain("Symbol()");
      expect(Object.keys(json(testStore))).not.toContain("Symbol()");
      expect(Object.keys(json(testStore))).not.toContain("Symbol()");
      expect(JSON.parse(JSON.stringify(testStore))).not.toHaveProperty(
        "Symbol()"
      );
      expect((testStore as any)["Symbol()"]).toBeUndefined();
    });

    it("does not leak Symbol() into saved storage data", async () => {
      const mockStorage = createMockStorage();
      const testStore = store({ count: 1, label: "ok" });

      persist(mockStorage, testStore, { key: "meta-save", debounceMs: 0 });
      testStore.count = 2;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["meta-save"]);
      flush();
      expect(saved).not.toHaveProperty("Symbol()");
      expect(saved).toMatchObject({ count: 2, label: "ok" });
    });

    it("does not leak Symbol() when allowList is set", async () => {
      const mockStorage = createMockStorage();
      const testStore = store({ count: 1, label: "ok", extra: true });

      persist(mockStorage, testStore, {
        key: "meta-allow",
        allowList: ["count"],
        debounceMs: 0,
      });
      testStore.count = 3;
      await waitForSave();

      expect(Object.keys(json(testStore))).not.toContain("Symbol()");
      const saved = JSON.parse(mockStorage.data["meta-allow"]);
      flush();
      expect(saved).toEqual({ count: 3 });
    });

    it("ignores a legacy Symbol() key when loading storage", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["legacy-meta"] = JSON.stringify({
        count: 9,
        label: "loaded",
        "Symbol()": { key: "legacy-meta", storage: "localStorage" },
      });

      const testStore = store({ count: 0, label: "init" });
      persist(mockStorage, testStore, { key: "legacy-meta" });

      flush();
      expect(testStore.count).toBe(9);
      expect(testStore.label).toBe("loaded");
      expect((testStore as any)["Symbol()"]).toBeUndefined();
      expect(Object.keys(json(testStore))).not.toContain("Symbol()");
    });
  });

  describe("computed() save", () => {
    it("skips computed() defined in initial state", async () => {
      const mockStorage = createMockStorage();
      const testStore = store({
        count: 1,
        doubled: computed(function (this: { count: number }) {
          return this.count * 2;
        }),
      });

      persist(mockStorage, testStore, { key: "computed-init", debounceMs: 0 });
      testStore.count = 4;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["computed-init"]);
      flush();
      expect(saved).toEqual({ count: 4 });
      expect(saved).not.toHaveProperty("doubled");
    });

    it("skips computed() attached after store creation", async () => {
      const mockStorage = createMockStorage();
      const testStore = store({ count: 1, label: "ok" });
      (testStore as any).doubled = computed(() => testStore.count * 2);

      persist(mockStorage, testStore, {
        key: "computed-attached",
        debounceMs: 0,
      });
      testStore.count = 5;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["computed-attached"]);
      flush();
      expect(saved).toEqual({ count: 5, label: "ok" });
      expect(saved).not.toHaveProperty("doubled");
    });

    it("skips nested computed() properties", async () => {
      const mockStorage = createMockStorage();
      const testStore = store({
        user: { firstName: "Ada", lastName: "Lovelace" },
      });
      (testStore.user as any).fullName = computed(
        () => `${testStore.user.firstName} ${testStore.user.lastName}`
      );

      persist(mockStorage, testStore, { key: "computed-nested", debounceMs: 0 });
      testStore.user.firstName = "Grace";
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["computed-nested"]);
      flush();
      expect(saved.user).toEqual({ firstName: "Grace", lastName: "Lovelace" });
      expect(saved.user).not.toHaveProperty("fullName");
    });

    it("skips computed() in multi-store persistence", async () => {
      const mockStorage = createMockStorage();
      const countStore = store({ count: 1 });
      (countStore as any).doubled = computed(() => countStore.count * 2);
      const labelStore = store({ label: "ok" });

      persist(mockStorage, [countStore, labelStore], {
        key: "computed-multi",
        debounceMs: 0,
      });
      countStore.count = 6;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["computed-multi"]);
      flush();
      expect(saved).toMatchObject({ count: 6, label: "ok" });
      expect(saved).not.toHaveProperty("doubled");
    });

    it("skips computed() even when listed in allowList", async () => {
      const mockStorage = createMockStorage();
      const testStore = store({ count: 1, label: "ok" });
      (testStore as any).doubled = computed(() => testStore.count * 2);

      persist(mockStorage, testStore, {
        key: "computed-allow",
        allowList: ["count", "doubled"],
        debounceMs: 0,
      });
      testStore.count = 7;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["computed-allow"]);
      flush();
      expect(saved).toEqual({ count: 7 });
      expect(saved).not.toHaveProperty("doubled");
    });

    it("skips computed() for multi-store persist with allowList and denyList", async () => {
      const mockStorage = createMockStorage();
      const countStore = store({ count: 1, temp: true });
      (countStore as any).doubled = computed(() => countStore.count * 2);
      const labelStore = store({ label: "ok", secret: "nope" });

      persist(mockStorage, [countStore, labelStore], {
        key: "computed-multi-filters",
        allowList: ["count", "label", "doubled"],
        denyList: ["secret"],
        debounceMs: 0,
      });
      countStore.count = 9;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["computed-multi-filters"]);
      flush();
      expect(saved).toEqual({ count: 9, label: "ok" });
      expect(saved).not.toHaveProperty("doubled");
      expect(saved).not.toHaveProperty("temp");
      expect(saved).not.toHaveProperty("secret");
    });

    it("skips computed() when denyList is set", async () => {
      const mockStorage = createMockStorage();
      const testStore = store({ count: 1, label: "ok", temp: true });
      (testStore as any).doubled = computed(() => testStore.count * 2);

      persist(mockStorage, testStore, {
        key: "computed-deny",
        denyList: ["temp"],
        debounceMs: 0,
      });
      testStore.count = 8;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["computed-deny"]);
      flush();
      expect(saved).toEqual({ count: 8, label: "ok" });
      expect(saved).not.toHaveProperty("doubled");
      expect(saved).not.toHaveProperty("temp");
    });
  });

  describe("computed() load", () => {
    it("skips saved computed keys and restores later writable keys", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["computed-load"] = JSON.stringify({
        doubled: 20,
        count: 10,
        label: "restored",
      });

      const testStore = store({ count: 1, label: "ok" });
      (testStore as any).doubled = computed(() => testStore.count * 2);

      flush();
      expect(() =>
        persist(mockStorage, testStore, { key: "computed-load" })
      ).not.toThrow();

      expect(testStore.count).toBe(10);
      expect(testStore.label).toBe("restored");
      expect((testStore as any).doubled).toBe(20);

      testStore.count = 11;
      flush();
      expect((testStore as any).doubled).toBe(22);
    });

    it("loads snapshots for computed() defined in initial state", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["computed-init-load"] = JSON.stringify({
        doubled: 2,
        count: 8,
      });

      const testStore = store({
        count: 1,
        doubled: computed(function (this: { count: number }) {
          return this.count * 2;
        }),
      });

      persist(mockStorage, testStore, { key: "computed-init-load" });

      flush();
      expect(testStore.count).toBe(8);
      expect(testStore.doubled).toBe(16);
    });

    it("keeps nested computed() reactive after loading nested keys", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["computed-nested-load"] = JSON.stringify({
        user: {
          fullName: "Saved Name",
          firstName: "Alan",
          lastName: "Turing",
        },
        label: "nested",
      });

      const testStore = store({
        user: { firstName: "Ada", lastName: "Lovelace" },
        label: "init",
      });
      (testStore.user as any).fullName = computed(
        () => `${testStore.user.firstName} ${testStore.user.lastName}`
      );

      persist(mockStorage, testStore, { key: "computed-nested-load" });

      flush();
      expect(testStore.user.firstName).toBe("Alan");
      expect(testStore.user.lastName).toBe("Turing");
      expect(testStore.label).toBe("nested");
      expect((testStore.user as any).fullName).toBe("Alan Turing");

      testStore.user.firstName = "Grace";
      flush();
      expect((testStore.user as any).fullName).toBe("Grace Turing");
    });

    it("loads multi-store snapshots that include computed keys", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["computed-multi-load"] = JSON.stringify({
        doubled: 4,
        count: 3,
        label: "multi",
      });

      const countStore = store({ count: 1 });
      (countStore as any).doubled = computed(() => countStore.count * 2);
      const labelStore = store({ label: "ok" });

      expect(() =>
        persist(mockStorage, [countStore, labelStore], {
          key: "computed-multi-load",
        })
      ).not.toThrow();

      expect(countStore.count).toBe(3);
      expect((countStore as any).doubled).toBe(6);
      expect(labelStore.label).toBe("multi");
    });

    it("loads allowList snapshots that still contain computed keys", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["computed-allow-load"] = JSON.stringify({
        doubled: 99,
        count: 12,
        label: "ignored-by-allow-on-save",
      });

      const testStore = store({ count: 1, label: "ok" });
      (testStore as any).doubled = computed(() => testStore.count * 2);

      persist(mockStorage, testStore, {
        key: "computed-allow-load",
        allowList: ["count", "doubled"],
      });

      flush();
      expect(testStore.count).toBe(12);
      expect(testStore.label).toBe("ignored-by-allow-on-save");
      expect((testStore as any).doubled).toBe(24);
    });

    it("loads multi-store snapshots with computed keys under allowList and denyList", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["computed-multi-filter-load"] = JSON.stringify({
        doubled: 50,
        count: 14,
        label: "filtered",
        temp: true,
      });

      const countStore = store({ count: 1, temp: false });
      (countStore as any).doubled = computed(() => countStore.count * 2);
      const labelStore = store({ label: "ok" });

      persist(mockStorage, [countStore, labelStore], {
        key: "computed-multi-filter-load",
        allowList: ["count", "label", "doubled"],
        denyList: ["temp"],
      });

      flush();
      expect(countStore.count).toBe(14);
      expect((countStore as any).doubled).toBe(28);
      expect(labelStore.label).toBe("filtered");
    });

    it("loads denyList snapshots that still contain computed keys", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["computed-deny-load"] = JSON.stringify({
        doubled: 99,
        count: 13,
        label: "kept",
        temp: true,
      });

      const testStore = store({ count: 1, label: "ok", temp: false });
      (testStore as any).doubled = computed(() => testStore.count * 2);

      persist(mockStorage, testStore, {
        key: "computed-deny-load",
        denyList: ["temp"],
      });

      flush();
      expect(testStore.count).toBe(13);
      expect(testStore.label).toBe("kept");
      expect(testStore.temp).toBe(true);
      expect((testStore as any).doubled).toBe(26);
    });

    it("preserves computed() inside top-level array elements across save and reload", async () => {
      const mockStorage = createMockStorage();
      const source = store({
        items: [{ x: 1, y: 2 }],
      });
      (source.items[0] as any).d = computed(() => source.items[0].x * 2);

      persist(mockStorage, source, { key: "array-computed-save", debounceMs: 0 });
      source.items[0].x = 4;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["array-computed-save"]);
      flush();
      expect(saved.items[0]).toEqual({ x: 4, y: 2 });
      expect(saved.items[0]).not.toHaveProperty("d");

      const reloaded = store({
        items: [{ x: 0, y: 0 }],
      });
      (reloaded.items[0] as any).d = computed(() => reloaded.items[0].x * 2);
      persist(mockStorage, reloaded, { key: "array-computed-save" });

      flush();
      expect(reloaded.items[0].x).toBe(4);
      expect(reloaded.items[0].y).toBe(2);
      expect("d" in reloaded.items[0]).toBe(true);
      expect((reloaded.items[0] as any).d).toBe(8);
      reloaded.items[0].x = 5;
      flush();
      expect((reloaded.items[0] as any).d).toBe(10);
    });

    it("keeps computed() when loading a legacy snapshot into array elements", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["array-computed-legacy"] = JSON.stringify({
        items: [
          { d: 99, x: 6, y: 7 },
          { x: 8, y: 9 },
        ],
      });

      const testStore = store({
        items: [{ x: 1, y: 2 }],
      });
      (testStore.items[0] as any).d = computed(() => testStore.items[0].x * 2);

      persist(mockStorage, testStore, { key: "array-computed-legacy" });

      flush();
      expect(testStore.items).toHaveLength(2);
      expect(testStore.items[0].x).toBe(6);
      expect(testStore.items[0].y).toBe(7);
      expect("d" in testStore.items[0]).toBe(true);
      expect((testStore.items[0] as any).d).toBe(12);
      expect(testStore.items[1]).toEqual({ x: 8, y: 9 });
      testStore.items[0].x = 3;
      flush();
      expect((testStore.items[0] as any).d).toBe(6);
    });

    it("preserves nested computed() inside array element objects", async () => {
      const mockStorage = createMockStorage();
      const source = store({
        items: [{ meta: { n: 1 }, label: "a" }],
      });
      (source.items[0].meta as any).doubled = computed(
        () => source.items[0].meta.n * 2
      );

      persist(mockStorage, source, {
        key: "array-nested-computed-save",
        debounceMs: 0,
      });
      source.items[0].meta.n = 5;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["array-nested-computed-save"]);
      flush();
      expect(saved.items[0].meta).toEqual({ n: 5 });
      expect(saved.items[0].meta).not.toHaveProperty("doubled");

      const reloaded = store({
        items: [{ meta: { n: 0 }, label: "z" }],
      });
      (reloaded.items[0].meta as any).doubled = computed(
        () => reloaded.items[0].meta.n * 2
      );
      persist(mockStorage, reloaded, { key: "array-nested-computed-save" });

      flush();
      expect(reloaded.items[0].label).toBe("a");
      expect(reloaded.items[0].meta.n).toBe(5);
      expect("doubled" in reloaded.items[0].meta).toBe(true);
      expect((reloaded.items[0].meta as any).doubled).toBe(10);
      reloaded.items[0].meta.n = 7;
      flush();
      expect((reloaded.items[0].meta as any).doubled).toBe(14);
    });

    it("loads a legacy snapshot into nested objects inside array elements", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["array-nested-computed-legacy"] = JSON.stringify({
        items: [{ meta: { doubled: 40, n: 9 }, label: "legacy" }],
      });

      const testStore = store({
        items: [{ meta: { n: 1 }, label: "a" }],
      });
      (testStore.items[0].meta as any).doubled = computed(
        () => testStore.items[0].meta.n * 2
      );

      persist(mockStorage, testStore, { key: "array-nested-computed-legacy" });

      flush();
      expect(testStore.items[0].label).toBe("legacy");
      expect(testStore.items[0].meta.n).toBe(9);
      expect("doubled" in testStore.items[0].meta).toBe(true);
      expect((testStore.items[0].meta as any).doubled).toBe(18);
    });

    it("preserves computed() in arrays nested inside objects across save and reload", async () => {
      const mockStorage = createMockStorage();
      const source = store({
        box: { items: [{ x: 1 }] },
      });
      (source.box.items[0] as any).d = computed(() => source.box.items[0].x * 2);

      persist(mockStorage, source, {
        key: "nested-array-computed-save",
        debounceMs: 0,
      });
      source.box.items[0].x = 3;
      await waitForSave();

      const saved = JSON.parse(mockStorage.data["nested-array-computed-save"]);
      flush();
      expect(saved.box.items[0]).toEqual({ x: 3 });
      expect(saved.box.items[0]).not.toHaveProperty("d");

      const reloaded = store({
        box: { items: [{ x: 0 }] },
      });
      (reloaded.box.items[0] as any).d = computed(
        () => reloaded.box.items[0].x * 2
      );
      persist(mockStorage, reloaded, { key: "nested-array-computed-save" });

      flush();
      expect(reloaded.box.items[0].x).toBe(3);
      expect("d" in reloaded.box.items[0]).toBe(true);
      expect((reloaded.box.items[0] as any).d).toBe(6);
      reloaded.box.items[0].x = 8;
      flush();
      expect((reloaded.box.items[0] as any).d).toBe(16);
    });

    it("loads a legacy snapshot into arrays nested inside objects", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["nested-array-computed-legacy"] = JSON.stringify({
        box: { items: [{ d: 50, x: 11 }] },
      });

      const testStore = store({
        box: { items: [{ x: 1 }, { x: 2 }] },
      });
      (testStore.box.items[0] as any).d = computed(
        () => testStore.box.items[0].x * 2
      );

      persist(mockStorage, testStore, { key: "nested-array-computed-legacy" });

      flush();
      expect(testStore.box.items).toHaveLength(1);
      expect(testStore.box.items[0].x).toBe(11);
      expect("d" in testStore.box.items[0]).toBe(true);
      expect((testStore.box.items[0] as any).d).toBe(22);
      testStore.box.items[0].x = 4;
      flush();
      expect((testStore.box.items[0] as any).d).toBe(8);
    });

    it("restores writable keys from a snapshot with computed and legacy Symbol()", () => {
      const mockStorage = createMockStorage();
      mockStorage.data["legacy-computed"] = JSON.stringify({
        "Symbol()": { key: "legacy-computed" },
        doubled: 2,
        count: 4,
        label: "clean",
      });

      const testStore = store({ count: 1, label: "ok" });
      (testStore as any).doubled = computed(() => testStore.count * 2);

      persist(mockStorage, testStore, { key: "legacy-computed" });

      flush();
      expect(testStore.count).toBe(4);
      expect(testStore.label).toBe("clean");
      expect((testStore as any).doubled).toBe(8);
      expect((testStore as any)["Symbol()"]).toBeUndefined();
      expect(Object.keys(json(testStore))).toEqual(
        expect.arrayContaining(["count", "label", "doubled"])
      );
      expect(Object.keys(json(testStore))).not.toContain("Symbol()");
    });

    it("shares persist metadata through the global WeakMap brand", () => {
      const mockStorage = createMockStorage();
      const testStore = store({ count: 1 });

      persist(mockStorage, testStore, { key: "global-meta" });

      const shared = (globalThis as Record<PropertyKey, unknown>)[
        Symbol.for("jods.persist.meta")
      ] as WeakMap<object, { key: string }>;
      flush();
      expect(shared).toBeInstanceOf(WeakMap);
      expect(shared.get(testStore)?.key).toBe("global-meta");
      expect(isPersisted(testStore)).toBe(true);
    });
  });
});
