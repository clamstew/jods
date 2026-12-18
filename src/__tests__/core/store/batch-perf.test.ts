import { describe, it, expect, vi, beforeEach } from "vitest";
import { store } from "../../../core/store";
import { json } from "../../../core/json";
import { computed } from "../../../core/computed";
import { resetBatchState } from "../../../core/batch";

/**
 * Regression coverage for #90 batch hot-path changes:
 * - plain keys skip recordBatchChange
 * - STORE_GEN bumps once at flush (json mid-batch skips cache via isBatchActive)
 * - settable computeds still defer through the changes Map
 */
describe("batch performance semantics (#90)", () => {
  beforeEach(() => {
    resetBatchState();
    vi.clearAllMocks();
  });

  it("notifies once for 1000 plain batched writes", () => {
    const s = store({ count: 0 });
    const sub = vi.fn();
    s.subscribe(sub);
    sub.mockClear();

    s.batch(() => {
      for (let i = 0; i < 1000; i++) {
        s.count = i;
      }
    });

    expect(s.count).toBe(999);
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("json() inside a batch sees live values after each write", () => {
    const s = store({ count: 0, name: "a" });

    s.batch(() => {
      s.count = 1;
      expect(json(s).count).toBe(1);
      expect(json(s).name).toBe("a");

      s.count = 2;
      s.name = "b";
      const mid = json(s);
      expect(mid.count).toBe(2);
      expect(mid.name).toBe("b");
    });

    const after = json(s);
    expect(after.count).toBe(2);
    expect(after.name).toBe("b");
  });

  it("json() after nested writes inside a batch is fresh", () => {
    const s = store({
      profile: { prefs: { theme: "light" } },
    });

    s.batch(() => {
      s.profile.prefs.theme = "dark";
      expect(json(s).profile.prefs.theme).toBe("dark");
      s.profile.prefs.theme = "system";
      expect(json(s).profile.prefs.theme).toBe("system");
    });

    expect(json(s).profile.prefs.theme).toBe("system");
  });

  it("notifies once for nested-only writes in a batch (#72)", () => {
    const s = store({ user: { profile: { age: 1 } } });
    const sub = vi.fn((state: any) => {
      void state.user.profile.age;
    });
    s.subscribe(sub);
    sub.mockClear();

    s.batch(() => {
      s.user.profile.age = 2;
      s.user.profile.age = 3;
    });

    expect(s.user.profile.age).toBe(3);
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("defers settable computed setters until batch commit", () => {
    const setter = vi.fn(function (this: any, v: number) {
      this.a = v / 2;
      this.b = v / 2;
    });
    const computedFn = computed(function (this: any) {
      return this.a + this.b;
    });
    (computedFn as any).set = setter;

    const s = store({ a: 1, b: 2, sum: computedFn });
    const sub = vi.fn();
    s.subscribe(sub);
    sub.mockClear();

    s.batch(() => {
      (s as any).sum = 20;
      // Setter deferred — a/b unchanged until commit.
      expect(s.a).toBe(1);
      expect(s.b).toBe(2);
      expect(setter).not.toHaveBeenCalled();
    });

    expect(setter).toHaveBeenCalledTimes(1);
    expect(s.a).toBe(10);
    expect(s.b).toBe(10);
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("beginBatch/commitBatch still coalesce plain writes", () => {
    const s = store({ x: 0, y: 0 });
    const sub = vi.fn();
    s.subscribe(sub);
    sub.mockClear();

    s.beginBatch();
    s.x = 1;
    expect(json(s).x).toBe(1);
    s.y = 2;
    s.commitBatch();

    expect(s.getState()).toEqual({ x: 1, y: 2 });
    expect(sub).toHaveBeenCalledTimes(1);
  });
});
