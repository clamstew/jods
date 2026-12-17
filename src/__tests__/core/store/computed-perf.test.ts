import { describe, it, expect, vi } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../core/computed";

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
    s.subscribe(sub);
    sub.mockClear();

    s.count = 3;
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
    s.subscribe(sub);
    sub.mockClear();

    s.name = "b";
    expect(sub).not.toHaveBeenCalled();

    s.count = 2;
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
});
