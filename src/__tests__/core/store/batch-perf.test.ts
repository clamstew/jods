import { describe, it, expect, vi, beforeEach } from "vitest";
import { batch, beginBatch, commitBatch } from "../../../batch/index";
import { store } from "../../../core/store";
import { json } from "../../../json";
import { computed } from "../../../computed";
import { resetBatchState } from "../../../test/engineTestUtils";
import { flush, onUpdate } from "../../../index";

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
    onUpdate(s, sub);
    sub.mockClear();

    batch(s, () => {
      for (let i = 0; i < 1000; i++) {
        s.count = i;
      }
    });

    flush();
    expect(s.count).toBe(999);
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("json() inside a batch sees live values after each write", () => {
    const s = store({ count: 0, name: "a" });

    batch(s, () => {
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

    batch(s, () => {
      s.profile.prefs.theme = "dark";
      expect(json(s).profile.prefs.theme).toBe("dark");
      s.profile.prefs.theme = "system";
      expect(json(s).profile.prefs.theme).toBe("system");
    });

    expect(json(s).profile.prefs.theme).toBe("system");
  });

  it("notifies once for nested-only writes in a batch (#72)", () => {
    const s = store({ user: { profile: { age: 1 } } });
    const sub = vi.fn(() => {
      void s.user.profile.age;
    });
    onUpdate(s, sub);
    sub.mockClear();

    batch(s, () => {
      s.user.profile.age = 2;
      s.user.profile.age = 3;
    });

    flush();
    expect(s.user.profile.age).toBe(3);
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("runs the setter of a computed value at once, and tells subscribers at the end", () => {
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
    onUpdate(s, sub);
    sub.mockClear();

    batch(s, () => {
      (s as any).sum = 20;
      // As for every other write. In 4.7 the setter waited, so these still were the old values.
      expect([s.a, s.b, (s as any).sum]).toEqual([10, 10, 20]);
      expect(sub).not.toHaveBeenCalled();
    });

    expect(setter).toHaveBeenCalledTimes(1);
    expect(s.a).toBe(10);
    expect(s.b).toBe(10);
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("beginBatch/commitBatch still coalesce plain writes", () => {
    const s = store({ x: 0, y: 0 });
    const sub = vi.fn();
    onUpdate(s, sub);
    sub.mockClear();

    beginBatch(s);
    s.x = 1;
    expect(json(s).x).toBe(1);
    s.y = 2;
    commitBatch();

    expect(json(s)).toEqual({ x: 1, y: 2 });
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("computed that first reads mid-batch sees later writes in that batch", () => {
    // #90 review: per-epoch deferral must not skip subscribers that attach
    // after the first write (Set.add per write is sufficient / already used).
    const s = store({ a: 0 });
    const x = computed(() => s.a + 100);
    x();
    const y = computed(() => s.a * 2);
    batch(s, () => {
      s.a = 1;
      y();
      s.a = 2;
    });
    expect(y()).toBe(4);
  });

  it("nested batch leaves store computeds current after outer flush", () => {
    const s = store({
      x: 1,
      c: computed(function (this: { x: number }) {
        return this.x * 2;
      }),
    });
    onUpdate(s, () => {
      void s.x;
    });
    batch(s, () => {
      batch(s, () => {
        s.x = 2;
      });
      s.x = 3;
    });
    flush();
    expect(s.c).toBe(6);
  });

  it("writes to another store inside batch still notify that store", () => {
    const s1 = store({ a: 0 });
    const s2 = store({ b: 0 });
    let calls = 0;
    onUpdate(s2, () => {
      void s2.b;
      calls++;
    });
    s2.b = 1;
    calls = 0;
    batch(s1, () => {
      s2.b = 2;
    });
    flush();
    expect(calls).toBe(1);
    expect(s2.b).toBe(2);
  });

  it("replaced settable computed inside batch uses the new setter", () => {
    const c1 = computed(function (this: { a: number; b: number }) {
      return this.a + this.b;
    });
    (c1 as any).set = function (this: { a: number; b: number }, v: number) {
      this.a = v - this.b;
    };
    const c2 = computed(function (this: { a: number; b: number }) {
      return this.a * this.b;
    });
    (c2 as any).set = function (this: { a: number; b: number }, v: number) {
      this.a = v / this.b;
    };

    const s = store({ a: 1, b: 2, sum: c1 });
    batch(s, () => {
      (s as any).sum = c2;
      (s as any).sum = 10;
    });
    expect(s.a).toBe(5);
    expect(s.sum).toBe(10);
  });
});
