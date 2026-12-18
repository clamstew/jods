import { describe, it, expect } from "vitest";
import { store } from "../../../core/store";
import { computed } from "../../../core/computed";

/**
 * Computed freshness: mid-batch reads, array length deps, nested computed replace.
 * Case 1 regressed in c6e34d7 (batch coalesce). Cases 2–3 never worked on main.
 */
describe("computed stale / freshness", () => {
  it("cross-store batch: mid-batch computed read is fresh when peer has subscribers", () => {
    const s1 = store({ x: 0 });
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    let mid: number | undefined;
    let subSaw: number | undefined;
    s2.subscribe(() => {
      void s2.b;
      subSaw = s2.dbl as number;
    });
    s1.batch(() => {
      s2.b = 5;
      mid = s2.dbl as number;
    });
    expect(mid).toBe(10);
    expect(subSaw).toBe(10);
    expect(s2.dbl).toBe(10);
  });

  it("cross-store batch: mid-batch computed stays fresh without peer subscribers", () => {
    const s1 = store({ x: 0 });
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    let mid: number | undefined;
    s1.batch(() => {
      s2.b = 5;
      mid = s2.dbl as number;
    });
    expect(mid).toBe(10);
    expect(s2.dbl).toBe(10);
  });

  it("same-store batch: computed is fresh after flush (and mid-batch when read)", () => {
    const s = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    let mid: number | undefined;
    s.subscribe(() => {
      void s.b;
    });
    s.batch(() => {
      s.b = 5;
      mid = s.dbl as number;
    });
    expect(mid).toBe(10);
    expect(s.dbl).toBe(10);
  });

  it("computed on saved array ref tracks length after push/pop/splice", () => {
    const s = store({ items: [1, 2] });
    const ref = s.items;
    const c = computed(() => ref.length);
    expect(c()).toBe(2);

    ref.push(3);
    expect(ref.length).toBe(3);
    expect(c()).toBe(3);

    ref.pop();
    expect(c()).toBe(2);

    ref.splice(0, 1, 9, 8);
    expect(c()).toBe(3);
  });

  it("computed on store path tracks nested array length after push", () => {
    const s = store({ box: { items: [1, 2] } });
    const c = computed(() => s.box.items.length);
    expect(c()).toBe(2);
    s.box.items.push(3);
    expect(c()).toBe(3);
    expect([...s.box.items]).toEqual([1, 2, 3]);
  });

  it("computed on top-level array length via store path", () => {
    const s = store({ items: [1] as number[] });
    const c = computed(() => s.items.length);
    expect(c()).toBe(1);
    s.items.push(2, 3);
    expect(c()).toBe(3);
  });

  it("replacing a nested value with a computed is readable and tracks deps", () => {
    const s = store({ obj: { a: 1, val: 5 } });
    const outer = computed(() => s.obj.val);
    expect(outer()).toBe(5);

    s.obj.val = computed(() => s.obj.a * 10);
    expect(s.obj.val).toBe(10);
    expect(outer()).toBe(10);

    s.obj.a = 3;
    expect(s.obj.val).toBe(30);
    expect(outer()).toBe(30);
  });

  it("nested computed assignment updates getState signal-held definition", () => {
    const s = store({ obj: { a: 2, val: 0 } });
    s.obj.val = computed(() => s.obj.a + 1);
    expect(s.obj.val).toBe(3);
    const snap = s.getState() as { obj: { val: unknown } };
    expect(typeof snap.obj.val).toBe("function");
  });
});
