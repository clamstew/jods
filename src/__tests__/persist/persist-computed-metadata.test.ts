import { describe, it, expect, vi } from "vitest";
import { store } from "../../core/store";
import { computed } from "../../computed";
import { json } from "../../json";
import { persist, isPersisted, getPersistMeta } from "../../persist";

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

      expect(isPersisted(testStore)).toBe(true);
      expect(getPersistMeta(testStore)).toEqual({
        key: "meta-leak",
        storage: mockStorage,
      });
      expect(Object.keys(testStore)).not.toContain("Symbol()");
      expect(Object.keys(json(testStore))).not.toContain("Symbol()");
      expect(Object.keys(testStore.getState())).not.toContain("Symbol()");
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

      expect(() =>
        persist(mockStorage, testStore, { key: "computed-load" })
      ).not.toThrow();

      expect(testStore.count).toBe(10);
      expect(testStore.label).toBe("restored");
      expect((testStore as any).doubled).toBe(20);

      testStore.count = 11;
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

      expect(testStore.user.firstName).toBe("Alan");
      expect(testStore.user.lastName).toBe("Turing");
      expect(testStore.label).toBe("nested");
      expect((testStore.user as any).fullName).toBe("Alan Turing");

      testStore.user.firstName = "Grace";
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

      expect(testStore.count).toBe(13);
      expect(testStore.label).toBe("kept");
      expect(testStore.temp).toBe(true);
      expect((testStore as any).doubled).toBe(26);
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

      expect(testStore.count).toBe(4);
      expect(testStore.label).toBe("clean");
      expect((testStore as any).doubled).toBe(8);
      expect((testStore as any)["Symbol()"]).toBeUndefined();
      expect(Object.keys(json(testStore))).toEqual(
        expect.arrayContaining(["count", "label", "doubled"])
      );
      expect(Object.keys(json(testStore))).not.toContain("Symbol()");
    });
  });
});
