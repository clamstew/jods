import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core/store";
import {
  persist,
  NEVER_PERSIST,
  ALWAYS_PERSIST,
  isPersistStorage,
} from "../../persist";
import { filter } from "../../persist/filter";
import { flush } from "../../index";

describe("jods/persist issue 317 regressions", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const memory = () => {
    const data: Record<string, string> = {};
    return {
      data,
      getItem: (key: string) => data[key] ?? null,
      setItem: (key: string, value: string) => {
        data[key] = value;
      },
    };
  };

  it("does not save a stringified NEVER_PERSIST or ALWAYS_PERSIST key", () => {
    const storage = memory();
    const s: any = store({ n: 1, secret: "x" });
    persist(storage, s, { key: "k", debounceMs: 0, filter: filter() });
    flush();
    s[NEVER_PERSIST] = ["secret"];
    flush();
    s[ALWAYS_PERSIST] = ["n"];
    flush();
    s.n = 2;
    flush();
    vi.advanceTimersByTime(200);
    const saved = JSON.parse(storage.data.k);
    // In 4.x the mark on a store did nothing, and `secret` was saved. Now it counts.
    expect(saved).toEqual({ n: 2 });
    expect(saved).not.toHaveProperty("Symbol(jods.neverPersist)");
    expect(saved).not.toHaveProperty("Symbol(jods.alwaysPersist)");
    expect(Object.keys(saved).some((key) => key.startsWith("Symbol("))).toBe(
      false
    );
  });

  it("does not load a stored stringified symbol key into the store", () => {
    const storage = memory();
    storage.data.k = JSON.stringify({
      n: 5,
      "Symbol(jods.neverPersist)": ["secret"],
    });
    const s: any = store({ n: 1, secret: "x" });
    persist(storage, s, { key: "k" });
    flush();
    expect(s.n).toBe(5);
    expect(s["Symbol(jods.neverPersist)"]).toBeUndefined();
  });

  it("isPersistStorage is false for a class or function with static getItem and setItem", () => {
    class StorageClass {
      static getItem() {
        return null;
      }
      static setItem() {}
    }
    function StorageFn() {}
    (StorageFn as any).getItem = () => null;
    (StorageFn as any).setItem = () => {};
    const objectStorage = {
      getItem() {
        return null;
      },
      setItem() {},
    };

    expect(isPersistStorage(StorageClass)).toBe(false);
    expect(isPersistStorage(StorageFn)).toBe(false);
    expect(isPersistStorage(objectStorage)).toBe(true);
    expect(isPersistStorage(null)).toBe(false);
    expect(isPersistStorage(undefined)).toBe(false);
  });
});
