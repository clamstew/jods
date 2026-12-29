import { describe, it, expect } from "vitest";
import { store } from "../../core/store";
import { persist } from "../../persist";
import { computed } from "../../computed";
import { flush } from "../../index";

const createMockStorage = () => {
  const storage: {
    data: Record<string, string>;
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
  } = {
    data: {} as Record<string, string>,
    getItem: (key: string) => storage.data[key] || null,
    setItem: (key: string, value: string) => {
      storage.data[key] = value;
    },
    removeItem: (key: string) => {
      delete storage.data[key];
    },
  };
  return storage;
};

describe("jods/persist prototype key safety", () => {
  it("does not mutate the store prototype when loading __proto__", () => {
    const mockStorage = createMockStorage();
    mockStorage.data["proto-root"] =
      '{"__proto__": {"polluted": true}, "count": 2}';

    const testStore = store({ count: 0 });
    persist(mockStorage, testStore, { key: "proto-root" });

    flush();
    expect(Object.getPrototypeOf(testStore)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    expect(testStore.count).toBe(2);
    expect(Object.prototype.hasOwnProperty.call(testStore, "__proto__")).toBe(
      false
    );
  });

  it("ignores constructor and prototype keys in stored JSON", () => {
    const mockStorage = createMockStorage();
    mockStorage.data["proto-keys"] = JSON.stringify({
      constructor: { polluted: true },
      prototype: { polluted: true },
      count: 7,
    });

    const testStore = store({ count: 0, label: "ok" });
    persist(mockStorage, testStore, { key: "proto-keys" });

    flush();
    expect(testStore.count).toBe(7);
    expect(testStore.label).toBe("ok");
    expect(Object.getPrototypeOf(testStore)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    expect((testStore as any).prototype).toBeUndefined();
  });

  it("skips nested __proto__ keys when merging into computed subtrees", () => {
    const mockStorage = createMockStorage();
    mockStorage.data["proto-nested"] = JSON.stringify({
      user: JSON.parse(
        '{"__proto__": {"polluted": true}, "constructor": {"x": 1}, "name": "Ada"}'
      ),
    });

    const testStore = store({
      user: { name: "init" },
    });
    (testStore.user as any).label = computed(() => testStore.user.name);

    persist(mockStorage, testStore, { key: "proto-nested" });

    flush();
    expect(testStore.user.name).toBe("Ada");
    expect(Object.getPrototypeOf(testStore.user)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(testStore)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
  });

  it("skips prototype keys when persisting multiple stores", () => {
    const mockStorage = createMockStorage();
    mockStorage.data["proto-multi"] =
      '{"__proto__": {"polluted": true}, "count": 4, "name": "n"}';

    const countStore = store({ count: 0 });
    const nameStore = store({ name: "init" });
    persist(mockStorage, [countStore, nameStore], { key: "proto-multi" });

    flush();
    expect(countStore.count).toBe(4);
    expect(nameStore.name).toBe("n");
    expect(Object.getPrototypeOf(countStore)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(nameStore)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
  });
});
