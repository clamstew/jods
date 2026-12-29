import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { assign } from "../../../core/store/engine";
import { follow } from "../../helpers/follow";
import { flush, json, onUpdate } from "../../../index";
import { printed } from "../../../test/engineTestUtils";

/**
 * Regression coverage for #91 computed getTrap fast paths:
 * - computed keys resolve before API / makeReactive work
 * - primitive dep reads skip makeReactive
 * - dependency tracking + subscriber notify stay correct
 */
describe("computed read performance semantics (#91)", () => {
  it("recomputes after a dependency write", () => {
    const s = store({
      count: 1,
      double: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });

    expect(s.double).toBe(2);
    s.count = 5;
    expect(s.double).toBe(10);
  });

  it("notifies a subscriber when a computed dependency changes", () => {
    const s = store({
      count: 1,
      double: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    const sub = vi.fn(() => {
      void s.double;
    });
    onUpdate(s, sub);
    sub.mockClear();

    s.count = 3;
    flush();
    expect(sub).toHaveBeenCalledTimes(1);
    expect(s.double).toBe(6);
  });

  it("tracks computed key as a dependency for filtered subscribers", () => {
    const s = store({
      count: 1,
      name: "a",
      double: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    // Read through the proxy so getTrap records the computed key dependency.
    const sub = vi.fn(() => {
      void s.double;
    });
    onUpdate(s, sub);
    sub.mockClear();

    s.name = "b";
    flush();
    expect(sub).not.toHaveBeenCalled();

    s.count = 2;
    flush();
    expect(sub).toHaveBeenCalledTimes(1);
  });

  it("supports computed assigned after store creation (bench pattern)", () => {
    const s = store({
      count: 1,
      double: undefined as unknown as number,
    });
    s.double = computed(() => s.count * 2) as any;

    expect(s.double).toBe(2);
    s.count = 10;
    expect(s.double).toBe(20);
  });

  it("caches until a dependency write dirties it", () => {
    let calls = 0;
    const s = store({
      count: 1,
      double: computed(function (this: { count: number }) {
        calls++;
        return this.count * 2;
      }),
    });

    expect(s.double).toBe(2);
    expect(s.double).toBe(2);
    expect(calls).toBe(1);

    s.count = 4;
    expect(s.double).toBe(8);
    expect(calls).toBe(2);
  });

  it("dedupes notify when subscriber reads getState (no double fire)", () => {
    const s = store({ n: 0 });
    const perWrite: number[] = [];
    let total = 0;
    onUpdate(s, () => {
      total++;
      flush();
      void json(s);
      flush();
    });
    flush();
    for (let i = 1; i <= 3; i++) {
      const before = total;
      s.n = i;
      flush();
      perWrite.push(total - before);
      flush();
    }
    // Broken global-only fast path gave [2,2,2]. With __gen seeded at
    // subscribe and STORE_GEN bumped before signal.write, every write is 1.
    expect(perWrite).toEqual([1, 1, 1]);
  });

  it("COW snapshots include computed keys", () => {
    const s = store({
      count: 1,
      double: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    let snapKeys: string[] = [];
    follow(s, (st) => {
      snapKeys = Object.keys(st as object);
    });
    s.count = 2;
    flush();
    expect(snapKeys).toContain("count");
    expect(snapKeys).toContain("double");
  });

  it("subscriber mutating delivered state does not leak into later snaps", () => {
    const s = store({
      count: 1,
      double: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    let first: any;
    let second: any;
    follow(s, (st) => {
      if (!first) {
        first = st;
        (st as any).count = 999;
      } else {
        second = st;
      }
    });
    s.count = 2;
    s.count = 3;
    flush();
    expect(first.count).toBe(999);
    expect(second.count).toBe(3);
  });

  it("assign-assigned computed is invoked during another computed recompute", () => {
    const s = store({
      a: 2,
      quad: computed(function (this: { dbl: number }) {
        return this.dbl * 2;
      }),
    });
    assign(s, {
      dbl: computed(function (this: { a: number }) {
        return this.a * 2;
      }),
    } as any);
    expect(s.quad).toBe(8);
  });

  it("write inside subscriber then another write stays coherent with computeds", () => {
    const s = store({
      count: 1,
      double: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    follow(s, (st) => {
      if ((st as any).count === 2) {
        s.count = 5;
      }
    });
    s.count = 2;
    // Nested write during busy may defer nested notify (#94), but state must
    // land correctly for stores that also have computeds.
    flush();
    expect(s.count).toBe(5);
    expect(s.double).toBe(10);
  });

  it("throwing subscriber does not break later notifies with computeds", () => {
    const s = store({
      count: 1,
      double: computed(function (this: { count: number }) {
        return this.count * 2;
      }),
    });
    const good = vi.fn(() => {
      void s.double;
    });
    let shouldThrow = false;
    onUpdate(s, () => {
      if (shouldThrow) throw new Error("boom");
    });
    onUpdate(s, good);
    good.mockClear();
    shouldThrow = true;
    expect(printed(() => {
      s.count = 2;
    })).toContain("boom");
    shouldThrow = false;
    s.count = 3;
    expect(good).toHaveBeenCalled();
    expect(s.double).toBe(6);
  });
});
