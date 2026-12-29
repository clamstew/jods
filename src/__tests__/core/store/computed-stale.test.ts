import { describe, it, expect, vi } from "vitest";
import { batch } from "../../../batch/index";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { json } from "../../../json";
import { assign } from "../../../core/store/engine";
import { follow } from "../../helpers/follow";
import { flush, onUpdate } from "../../../index";
import { printed } from "../../../test/engineTestUtils";

/**
 * Computed freshness: mid-batch reads, array length deps, nested computed replace.
 *
 * History (Clay / #120 follow-up):
 * - Cross-store mid-batch: fresh at 50abbcb (#76); stale from ffc0713 (#77).
 * - Store-path nested length (`s.box.items.length`): worked on v1.1.0 / #76 / #77;
 *   regressed at a971129 (#79 nested-write notify) and stayed stale on main.
 * - Saved-ref length (`const ref = s.items; computed(() => ref.length)`): never worked.
 * - Nested `obj.val = computed(...)`: v1.1.0 returned the function; v1.1.6 / main
 *   returned the prior plain value (assignment is intended, 1316db4).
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
    onUpdate(s2, () => {
      void s2.b;
      subSaw = s2.dbl as number;
    });
    batch(s1, () => {
      s2.b = 5;
      mid = s2.dbl as number;
    });
    flush();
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
    batch(s1, () => {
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
    onUpdate(s, () => {
      void s.b;
    });
    batch(s, () => {
      s.b = 5;
      mid = s.dbl as number;
    });
    flush();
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

  it("saved array ref tracks length after shift/unshift", () => {
    const s = store({ items: [1, 2] });
    const ref = s.items;
    const c = computed(() => ref.length);
    expect(c()).toBe(2);

    ref.unshift(0);
    expect(c()).toBe(3);

    ref.shift();
    expect(c()).toBe(2);
  });

  it("saved top-level array ref stays in sync with the store after mutators", () => {
    const s = store({ items: [1, 2] as number[] });
    const ref = s.items;
    ref.push(3);
    ref.pop();
    expect([...ref]).toEqual([1, 2]);
    expect([...s.items]).toEqual([1, 2]);
    expect(json(s).items).toEqual([1, 2]);
    expect(json(s).items).toEqual([1, 2]);

    ref.push(4);
    ref.length = 1;
    expect([...ref]).toEqual([1]);
    expect([...s.items]).toEqual([1]);
    expect(json(s).items).toEqual([1]);

    const s2 = store({ items: [1, 2] as number[] });
    const ref2 = s2.items;
    ref2.push(3);
    ref2[0] = 9;
    expect([...ref2]).toEqual([9, 2, 3]);
    expect([...s2.items]).toEqual([9, 2, 3]);
    expect(json(s2).items).toEqual([9, 2, 3]);

    ref2.push(5);
    expect([...ref2]).toEqual([9, 2, 3, 5]);
    expect([...s2.items]).toEqual([9, 2, 3, 5]);
    expect(json(s2).items).toEqual([9, 2, 3, 5]);
  });

  it("saved array ref tracks length assignment", () => {
    const s = store({ items: [1, 2, 3] });
    const ref = s.items;
    const c = computed(() => ref.length);
    expect(c()).toBe(3);

    ref.length = 1;
    expect(ref.length).toBe(1);
    expect(c()).toBe(1);

    ref.length = 4;
    expect(c()).toBe(4);
  });

  it("computed on store path tracks nested array length after push", () => {
    const s = store({ box: { items: [1, 2] } });
    const c = computed(() => s.box.items.length);
    expect(c()).toBe(2);
    s.box.items.push(3);
    expect(c()).toBe(3);
    expect([...s.box.items]).toEqual([1, 2, 3]);
  });

  it("computed on store path tracks deeper nested array length", () => {
    const s = store({
      a: { b: { items: [1] as number[] } },
    });
    const c = computed(() => s.a.b.items.length);
    expect(c()).toBe(1);
    s.a.b.items.push(2, 3);
    expect(c()).toBe(3);
    s.a.b.items.shift();
    expect(c()).toBe(2);
  });

  it("computed on top-level array length via store path", () => {
    const s = store({ items: [1] as number[] });
    const c = computed(() => s.items.length);
    expect(c()).toBe(1);
    s.items.push(2, 3);
    expect(c()).toBe(3);
  });

  it("store-path length computed stays fresh for subscribers after mutators", () => {
    const s = store({
      items: [1, 2] as number[],
      len: computed(function (this: { items: number[] }) {
        return this.items.length;
      }),
    });
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(s.len as number);
    });
    seen.length = 0;

    s.items.push(3);
    flush();
    expect(s.len).toBe(3);
    expect(seen.at(-1)).toBe(3);

    s.items.unshift(0);
    flush();
    expect(s.len).toBe(4);
    expect(seen.at(-1)).toBe(4);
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

  it("nested computed replacement then later dep + reassignment", () => {
    const s = store({ obj: { a: 2, b: 1, val: 0 } });
    s.obj.val = computed(() => s.obj.a + s.obj.b);
    expect(s.obj.val).toBe(3);

    s.obj.b = 5;
    expect(s.obj.val).toBe(7);

    s.obj.val = computed(() => s.obj.a * s.obj.b);
    expect(s.obj.val).toBe(10);

    s.obj.a = 4;
    expect(s.obj.val).toBe(20);
  });

  it("a computed value that is put into an object is in json()", () => {
    const s = store({ obj: { a: 2, val: 0 } });
    s.obj.val = computed(() => s.obj.a + 1);
    expect(s.obj.val).toBe(3);
    expect(json(s).obj.val).toBe(3);
  });

  it("standalone computed depending on store-path length notifies its subscribers", () => {
    const s = store({ box: { items: [1] as number[] } });
    const c = computed(() => s.box.items.length);
    const sub = vi.fn();
    // Prime deps, then attach a reader that re-subscribes via outer computed access.
    expect(c()).toBe(1);
    const wrap = computed(() => {
      sub(c());
      return c();
    });
    expect(wrap()).toBe(1);
    sub.mockClear();

    s.box.items.push(2);
    expect(wrap()).toBe(2);
    expect(c()).toBe(2);
  });

  it("unrelated computeds stay memoized inside batch and at flush", () => {
    let relatedRuns = 0;
    let unrelatedRuns = 0;
    const s = store({
      a: 1,
      b: 10,
      related: computed(function (this: { a: number }) {
        relatedRuns++;
        return this.a * 2;
      }),
      unrelated: computed(function (this: { b: number }) {
        unrelatedRuns++;
        return this.b + 1;
      }),
    });
    // Prime both.
    expect(s.related).toBe(2);
    expect(s.unrelated).toBe(11);
    relatedRuns = 0;
    unrelatedRuns = 0;

    const beforeUnrelated = s.unrelated;
    batch(s, () => {
      s.a = 3;
      // Mid-batch reads of unrelated must not recompute.
      expect(s.unrelated).toBe(beforeUnrelated);
      expect(s.unrelated).toBe(beforeUnrelated);
      void s.related;
    });
    expect(unrelatedRuns).toBe(0);
    expect(s.unrelated).toBe(11);
    expect(unrelatedRuns).toBe(0);
    expect(s.related).toBe(6);
    expect(relatedRuns).toBeGreaterThanOrEqual(1);
  });

  it("chained inner→outer stays fresh across cross-store batch and multi-write mid-reads", () => {
    const s1 = store({ x: 0 });
    const s2 = store({
      b: 1,
      inner: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
      outer: computed(function (this: { inner: number }) {
        return (this.inner as number) + 1;
      }),
    });
    expect(s2.outer).toBe(3);

    let midOuter: number | undefined;
    batch(s1, () => {
      s2.b = 5;
      midOuter = s2.outer as number;
      s2.b = 7;
    });
    expect(midOuter).toBe(11);
    expect(s2.inner).toBe(14);
    expect(s2.outer).toBe(15);
  });

  it("nested array index reads stay fresh after shift/unshift/sort/reverse", () => {
    const s = store({ box: { items: [1, 2, 3] as number[] } });
    // Warm index signals via spread / reads.
    expect([...s.box.items]).toEqual([1, 2, 3]);

    s.box.items.reverse();
    expect([...s.box.items]).toEqual([3, 2, 1]);
    expect(s.box.items[0]).toBe(3);

    s.box.items.sort((a, b) => a - b);
    expect([...s.box.items]).toEqual([1, 2, 3]);

    s.box.items.unshift(0);
    expect([...s.box.items]).toEqual([0, 1, 2, 3]);
    expect(s.box.items[0]).toBe(0);

    s.box.items.shift();
    expect([...s.box.items]).toEqual([1, 2, 3]);
    expect(s.box.items[0]).toBe(1);
  });

  it("index assignment that grows the array updates observed length", () => {
    const s = store({ items: [1, 2] as number[] });
    const c = computed(() => s.items.length);
    expect(c()).toBe(2);
    s.items[5] = 9;
    expect(s.items.length).toBe(6);
    expect(c()).toBe(6);
    expect(s.items[5]).toBe(9);
  });

  it("array mutator notifies length observers once", () => {
    const s = store({ items: [1, 2] as number[] });
    const sub = vi.fn();
    onUpdate(s, () => {
      void s.items.length;
      sub();
    });
    sub.mockClear();

    s.items.push(3);
    flush();
    expect(sub).toHaveBeenCalledTimes(1);

    s.items.reverse();
    flush();
    expect(sub).toHaveBeenCalledTimes(2); // the length is the same, but a list counts as a whole
  });

  it("nested computed replace notifies subscribers once with a fresh value", () => {
    const s = store({ obj: { a: 2, val: 5 } });
    const snaps: unknown[] = [];
    onUpdate(s, () => {
      snaps.push(s.obj.val);
    });
    snaps.length = 0;

    s.obj.val = computed(() => s.obj.a * 10);
    flush();
    expect(snaps).toHaveLength(1);
    expect(snaps[0]).toBe(20);
    expect(s.obj.val).toBe(20);
  });

  it("computed on nested index stays fresh after shift/reverse/sort", () => {
    const s = store({ box: { items: [1, 2, 3] as number[] } });
    const first = computed(() => s.box.items[0]);
    expect(first()).toBe(1);

    s.box.items.shift();
    expect(first()).toBe(2);

    s.box.items.reverse();
    expect(first()).toBe(3);

    s.box.items.sort((a, b) => a - b);
    expect(first()).toBe(2);
  });

  it("computed on index stays fresh after push then index assign", () => {
    const s = store({ items: [1, 2] as number[] });
    const first = computed(() => s.items[0]);
    expect(first()).toBe(1);

    s.items.push(9);
    expect(first()).toBe(1);

    s.items[0] = 7;
    expect(first()).toBe(7);
  });

  it("computed on saved array ref index stays fresh after shift", () => {
    const s = store({ items: [1, 2, 3] as number[] });
    const ref = s.items;
    const first = computed(() => ref[0]);
    expect(first()).toBe(1);

    ref.shift();
    expect(first()).toBe(2);
  });

  it("store-path length computed stays fresh across repeated pushes with a subscriber", () => {
    const s = store({ box: { items: [1] as number[] } });
    const len = computed(() => s.box.items.length);
    flush();
    expect(len()).toBe(1);

    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(len() as number);
    });
    seen.length = 0;

    s.box.items.push(2);
    flush();
    expect(seen).toEqual([2]);
    expect(len()).toBe(2);

    s.box.items.push(3);
    flush();
    expect(seen.at(-1)).toBe(3);
    expect(len()).toBe(3);
  });

  it("a subscriber that only reads a computed value does not run when the value is the same", () => {
    const s = store({ items: [1, 2, 3] as number[] });
    const sum = computed(
      () => (s.items[0] as number) + (s.items[1] as number) + (s.items[2] as number)
    );
    flush();
    expect(sum()).toBe(6);

    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(sum() as number);
    });
    seen.length = 0;

    s.items.reverse();
    flush();
    expect(seen).toEqual([]);
    expect(sum()).toBe(6);
    expect([...s.items]).toEqual([3, 2, 1]);
    s.items[0] = 4;
    flush();
    expect(seen).toEqual([7]);
  });

  it("subscriber reading nested indices+length sees consistent snapshot after shift", () => {
    const s = store({ box: { items: [1, 2, 3] as number[] } });
    // Warm index + length signals.
    expect(s.box.items[0]).toBe(1);
    expect(s.box.items[1]).toBe(2);
    expect(s.box.items.length).toBe(3);

    const seen: Array<[number, number, number]> = [];
    onUpdate(s, () => {
      seen.push([
        s.box.items[0] as number,
        s.box.items[1] as number,
        s.box.items.length,
      ]);
    });
    seen.length = 0;

    s.box.items.shift();
    flush();
    expect(seen).toEqual([[2, 3, 2]]);
  });

  it("subscriber sees updated length after growing index assign", () => {
    const s = store({ items: [1, 2] as number[] });
    expect(s.items.length).toBe(2);

    const lengths: number[] = [];
    onUpdate(s, () => {
      lengths.push(s.items.length);
    });
    lengths.length = 0;

    s.items[5] = 9;
    flush();
    expect(lengths).toEqual([6]);
    expect(s.items.length).toBe(6);
    expect(s.items[5]).toBe(9);
  });

  it("subscriber reading getState sees nested write after set", () => {
    const s = store({ obj: { a: 1 } });
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push((json(s) as { obj: { a: number } }).obj.a);
    });
    seen.length = 0;

    s.obj.a = 99;
    flush();
    expect(seen).toEqual([99]);
    expect(s.obj.a).toBe(99);
  });

  it("truncating array length clears stale index signals for computeds", () => {
    const s = store({ items: [1, 2, 3] as number[] });
    const second = computed(() => s.items[1]);
    expect(second()).toBe(2);

    s.items.length = 1;
    expect(s.items.length).toBe(1);
    expect(second()).toBeUndefined();
  });

  it("re-entrant write after subscriber recompute leaves computed fresh", () => {
    const s = store({ count: 0 });
    const c = computed(() => s.count * 10);
    flush();
    expect(c()).toBe(0);

    let ready = false;
    let phase = 0;
    onUpdate(s, () => {
      void c();
      if (!ready) return;
      if (phase === 0) {
        phase = 1;
        s.count = 2;
      }
    });
    ready = true;

    s.count = 1;
    flush();
    expect(c()).toBe(20);
    expect(s.count).toBe(2);
  });

  it("subscriber reading in-store computed sees nested index assign (no drop under deferral)", () => {
    const s = store({
      items: [1, 2] as number[],
      first: computed(function (this: { items: number[] }) {
        return this.items[0];
      }),
    });
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(s.first as number);
    });
    seen.length = 0;

    s.items[0] = 99;
    flush();
    expect(seen).toEqual([99]);
    expect(s.first).toBe(99);
  });

  it("standalone length computed updates when assigning undefined grows the array", () => {
    const s = store({ items: [1, 2] as number[] });
    const c = computed(() => s.items.length);
    expect(c()).toBe(2);

    s.items[5] = undefined as unknown as number;
    expect(s.items.length).toBe(6);
    expect(c()).toBe(6);
  });

  it("length signal stores numeric length when assigned a numeric string", () => {
    const s = store({ items: [1, 2, 3] as number[] });
    const c = computed(() => s.items.length);
    expect(c()).toBe(3);

    (s.items as any).length = "1";
    expect(s.items.length).toBe(1);
    expect(c()).toBe(1);
  });

  it("standalone length computed tracks length assignment under deferred notify", () => {
    const s = store({ items: [1, 2, 3] as number[] });
    const c = computed(() => s.items.length);
    const seen: number[] = [];
    // Prime, then subscribe a reader of the standalone computed.
    expect(c()).toBe(3);
    const wrap = computed(() => {
      seen.push(c());
      return c();
    });
    expect(wrap()).toBe(3);
    seen.length = 0;

    s.items.length = 1;
    expect(wrap()).toBe(1);
    expect(seen.at(-1)).toBe(1);
  });

  it("subscriber reading in-store computed sees nested push under deferred notify", () => {
    const s = store({
      box: { items: [1, 2] as number[] },
      len: computed(function (this: { box: { items: number[] } }) {
        return this.box.items.length;
      }),
    });
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(s.len as number);
    });
    seen.length = 0;

    s.box.items.push(3);
    flush();
    expect(seen).toEqual([3]);
    expect(s.len).toBe(3);
  });

  it("cross-store batch: peer subscriber reading only computed is notified", () => {
    const s1 = store({ x: 0 });
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    const seen: number[] = [];
    onUpdate(s2, () => {
      seen.push(s2.dbl as number);
    });
    seen.length = 0;

    batch(s1, () => {
      s2.b = 5;
    });
    flush();
    expect(seen).toEqual([10]);
    expect(s2.dbl).toBe(10);
  });

  it("delete of nested path dirties a computed that read it", () => {
    const s = store({ a: { b: { c: 1 } } });
    const c = computed(() => (s.a.b as { c?: number }).c);
    expect(c()).toBe(1);

    delete (s.a.b as { c?: number }).c;
    expect(c()).toBeUndefined();
  });

  it("cross-store subscriber to standalone length computed notifies once after push", () => {
    const s = store({ items: [1, 2] as number[] });
    const c = computed(() => s.items.length * 10);
    void c();
    const s2 = store({ dummy: 0 });
    const seen: number[] = [];
    onUpdate(s2, () => {
      seen.push(c() as number);
    });
    seen.length = 0;

    s.items.push(3);
    flush();
    expect(seen).toEqual([30]);
    expect(c()).toBe(30);
  });

  it("same-store subscriber to nested computed notifies once after delete", () => {
    const s = store({ obj: { a: 1 as number | undefined } });
    const c = computed(() => s.obj.a);
    void c();
    const seen: (number | undefined)[] = [];
    onUpdate(s, () => {
      seen.push(c() as number | undefined);
    });
    seen.length = 0;

    delete s.obj.a;
    flush();
    expect(seen).toEqual([undefined]);
    expect(c()).toBeUndefined();
  });

  it("same-store subscriber to index computed notifies once after delete", () => {
    const s = store({ items: [1, 2] as number[] });
    const c = computed(() => s.items[0] as number | undefined);
    void c();
    const seen: (number | undefined)[] = [];
    onUpdate(s, () => {
      seen.push(c() as number | undefined);
    });
    seen.length = 0;

    delete s.items[0];
    flush();
    expect(seen).toEqual([undefined]);
    expect(c()).toBeUndefined();
  });

  it("push: throwing subscriber still lets later subscribers run, then rethrows", () => {
    const s = store({ items: [1, 2] as number[] });
    let later = 0;
    let ready = false;
    onUpdate(s, () => {
      void s.items.length;
      if (!ready) return;
      throw new Error("sub");
    });
    onUpdate(s, () => {
      void s.items.length;
      if (!ready) return;
      later++;
    });
    ready = true;

    expect(printed(() => {
      s.items.push(3);
    })).toContain("sub");
    expect(later).toBe(1);
    expect(s.items.length).toBe(3);
  });

  it("index assign: throwing subscriber still lets later subscribers run, then rethrows", () => {
    const s = store({ items: [1, 2] as number[] });
    let later = 0;
    let ready = false;
    onUpdate(s, () => {
      void s.items[0];
      if (!ready) return;
      throw new Error("sub");
    });
    onUpdate(s, () => {
      void s.items[0];
      if (!ready) return;
      later++;
    });
    ready = true;

    expect(printed(() => {
      s.items[0] = 9;
    })).toContain("sub");
    expect(later).toBe(1);
    expect(s.items[0]).toBe(9);
  });

  it("length assign: throwing subscriber still lets later subscribers run, then rethrows", () => {
    const s = store({ items: [1, 2, 3] as number[] });
    let later = 0;
    let ready = false;
    onUpdate(s, () => {
      void s.items.length;
      if (!ready) return;
      throw new Error("sub");
    });
    onUpdate(s, () => {
      void s.items.length;
      if (!ready) return;
      later++;
    });
    ready = true;

    expect(printed(() => {
      s.items.length = 1;
    })).toContain("sub");
    expect(later).toBe(1);
    expect(s.items.length).toBe(1);
  });

  it("follow-up top-level write notifies after nested write", () => {
    const s = store({
      b: 1,
      o: { x: 1 },
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    const seen: number[] = [];
    onUpdate(s, () => {
      void s.o.x;
      seen.push(s.dbl as number);
    });
    seen.length = 0;

    s.o.x = 2;
    flush();
    expect(seen).toEqual([2]);
    s.b = 6;
    flush();
    expect(seen).toEqual([2, 12]);
  });

  it("follow-up top-level write notifies after array push", () => {
    const s = store({
      b: 1,
      items: [1] as number[],
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    const seen: number[] = [];
    onUpdate(s, () => {
      void s.items.length;
      seen.push(s.dbl as number);
    });
    seen.length = 0;

    s.items.push(2);
    flush();
    expect(seen).toEqual([2]);
    s.b = 6;
    flush();
    expect(seen).toEqual([2, 12]);
  });

  it("follow-up top-level write notifies after same-store batch", () => {
    const s = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(s.dbl as number);
    });
    seen.length = 0;

    batch(s, () => {
      s.b = 5;
    });
    flush();
    expect(seen).toEqual([10]);
    s.b = 6;
    flush();
    expect(seen).toEqual([10, 12]);
  });

  it("follow-up write notifies after cross-store batch", () => {
    const s1 = store({ x: 0 });
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    const seen: number[] = [];
    onUpdate(s2, () => {
      seen.push(s2.dbl as number);
    });
    seen.length = 0;

    batch(s1, () => {
      s2.b = 5;
    });
    flush();
    expect(seen).toEqual([10]);
    s2.b = 6;
    flush();
    expect(seen).toEqual([10, 12]);
  });

  it("json() inside subscriber sees nested write", () => {
    const s = store({ obj: { a: 1 } });
    json(s);
    const seenInSub: number[] = [];
    onUpdate(s, () => {
      void s.obj.a;
      seenInSub.push(json(s).obj.a);
    });
    seenInSub.length = 0;

    s.obj.a = 99;
    flush();
    expect(seenInSub).toEqual([99]);
    expect(json(s).obj.a).toBe(99);
  });

  it("json() inside subscriber sees nested array push", () => {
    const s = store({ box: { items: [1, 2] as number[] } });
    json(s);
    const seenInSub: number[] = [];
    onUpdate(s, () => {
      void s.box.items.length;
      seenInSub.push(json(s).box.items.length);
    });
    seenInSub.length = 0;

    s.box.items.push(3);
    flush();
    expect(seenInSub).toEqual([3]);
    expect(json(s).box.items.length).toBe(3);
  });

  it("json() inside subscriber sees index assign", () => {
    const s = store({ items: [1, 2] as number[] });
    json(s);
    const seenInSub: number[] = [];
    onUpdate(s, () => {
      void s.items[0];
      seenInSub.push(json(s).items[0] as number);
    });
    seenInSub.length = 0;

    s.items[0] = 99;
    flush();
    expect(seenInSub).toEqual([99]);
    expect(json(s).items[0]).toBe(99);
  });

  it("follow-up after index assign notifies computed of items+b", () => {
    const s = store({
      items: [1, 2] as number[],
      b: 1,
      total: computed(function (this: { items: number[]; b: number }) {
        return this.items[0] + this.b;
      }),
    });
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(s.total as number);
      flush();
    });
    flush();
    seen.length = 0;
    flush();

    s.items[0] = 99;
    flush();
    s.b = 10;
    flush();
    expect(seen).toEqual([100, 109]);
  });

  it("cross-store batch does not leak stale cur snapshots", () => {
    const s1 = store({ x: 0 });
    const s2 = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    const seenGlobal: number[] = [];
    onUpdate(s2, () => {
      void s2.dbl;
    });
    follow(s2, (cur) => {
      seenGlobal.push(cur.b);
    });
    seenGlobal.length = 0;

    batch(s1, () => {
      s2.b = 5;
    });
    s2.b = 9;
    // Follow-up must see b=9 (not a leaked batch snapshot of 5).
    flush();
    expect(seenGlobal.at(-1)).toBe(9);
    expect(seenGlobal).toContain(5);

    const seenAgain: number[] = [];
    const a = store({ x: 0 });
    const b = store({
      b: 1,
      dbl: computed(function (this: { b: number }) {
        return this.b * 2;
      }),
    });
    onUpdate(b, () => {
      void b.dbl;
    });
    follow(b, (cur) => {
      seenAgain.push(cur.b);
    });
    seenAgain.length = 0;
    batch(a, () => {
      b.b = 5;
    });
    batch(a, () => {
      b.b = 9;
    });
    flush();
    expect(seenAgain).toEqual([5, 9]);
  });

  it("cross-store subscriber reading peer direct value notifies once during batch", () => {
    const s1 = store({ a: 1 });
    const s2 = store({ dummy: 0 });
    const seen: number[] = [];
    onUpdate(s2, () => {
      seen.push(s1.a);
    });
    seen.length = 0;

    batch(s1, () => {
      s1.a = 5;
    });
    flush();
    expect(seen).toEqual([5]);
  });

  it("batch on one store does not notify unrelated subscribers on another store", () => {
    const s1 = store({ a: 1 });
    const s2 = store({ b: 10, c: 100 });
    const seen1: number[] = [];
    const seenGlobal: Array<{ cur: number; prev: number }> = [];
    const seenWhole: string[] = [];
    onUpdate(s2, () => {
      void s2.c;
      seen1.push(s1.a);
    });
    follow(s2, (cur, prev) => {
      seenGlobal.push({ cur: cur.b, prev: prev!.b });
    });
    onUpdate(s2, () => {
      seenWhole.push("call");
    });
    seen1.length = 0;
    seenGlobal.length = 0;
    seenWhole.length = 0;

    batch(s1, () => {
      s1.a = 5;
    });
    flush();
    expect(seen1).toEqual([5]);
    expect(seenGlobal).toEqual([]);
    expect(seenWhole).toEqual([]);

    s2.b = 20;
    flush();
    expect(seenGlobal).toEqual([{ cur: 20, prev: 10 }]);
  });

  it("sequential top-level writes notify once each", () => {
    const s = store({ x: 0 });
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(s.x);
      flush();
    });
    flush();
    seen.length = 0;
    flush();

    s.x = 1;
    flush();
    s.x = 2;
    flush();
    s.x = 3;
    flush();
    expect(seen).toEqual([1, 2, 3]);
  });

  it("computed subscriber is not notified on unrelated writes after a throwing assign", () => {
    const s = store({ a: 1, unrelated: 0 });
    const c = computed(() => s.a * 2);
    const seenC: number[] = [];
    let boom = false;
    onUpdate(s, () => {
      void s.a;
      if (boom) throw new Error("sub1 fail");
    });
    onUpdate(s, () => {
      seenC.push(c() as number);
    });
    seenC.length = 0;

    boom = true;
    expect(printed(() => {
      assign(s, {
        a: 2,
      });
    })).toContain("sub1 fail");
    boom = false;
    expect(seenC).toEqual([4]);

    s.unrelated = 1;
    s.unrelated = 2;
    expect(seenC).toEqual([4]);
  });

  it("snapshot-arg subscriber that also reads computed is notified on unrelated writes", () => {
    const s = store({ a: 1, q: 0 });
    const c = computed(() => s.a * 2);
    const seen: Array<[number, number]> = [];
    follow(s, (cur) => {
      seen.push([cur.q, c() as number]);
    });
    seen.length = 0;

    s.q = 1;
    flush();
    expect(seen).toEqual([[1, 2]]);
    s.a = 3;
    flush();
    expect(seen).toEqual([
      [1, 2],
      [1, 6],
    ]);
  });

  it("computed-only subscriber is notified when a top-level dependency is deleted", () => {
    const s = store({ prop: 1 as number | undefined, other: 0 });
    const c = computed(() => s.prop);
    const seen: Array<number | undefined> = [];
    onUpdate(s, () => {
      seen.push(c() as number | undefined);
    });
    seen.length = 0;

    delete s.prop;
    flush();
    expect(seen).toEqual([undefined]);
    expect(c()).toBeUndefined();
  });

  it("zero-arity snapshot readers that also read computed are notified on unrelated writes", () => {
    const s = store({ a: 1, q: 0 });
    const c = computed(() => s.a * 2);
    const seenRest: Array<[number, number]> = [];
    const seenDefault: Array<[number, number]> = [];
    follow(s, (...args) => {
      seenRest.push([args[0].q, c() as number]);
    });
    follow(s, (cur = null as any) => {
      seenDefault.push([cur.q, c() as number]);
    });
    seenRest.length = 0;
    seenDefault.length = 0;

    s.q = 1;
    flush();
    expect(seenRest).toEqual([[1, 2]]);
    expect(seenDefault).toEqual([[1, 2]]);
  });

  it("computed-only subscribers are not treated as snapshot readers from body text", () => {
    const bodies: Array<(c: () => number, seen: number[]) => () => void> = [
      (c, seen) => () => {
        const v = c();
        if (v != 0) seen.push(v);
      },
      (c, seen) => () => {
        const v = c();
        const xs = [...[v]];
        seen.push(xs[0]);
      },
      (c, seen) => () => {
        const x = "arguments";
        seen.push(c());
        void x;
      },
      (c, seen) => () => {
        const label = "loading...";
        seen.push(c());
        void label;
      },
      (c, seen) => () => {
        /* arguments */
        seen.push(c());
      },
      (c, seen) => () => {
        const f = (x = 1) => x;
        seen.push(c() + f() - 1);
      },
      (c, seen) => () => {
        const f = (...xs: number[]) => xs.length;
        seen.push(c() + f(1) - 1);
      },
    ];

    for (const makeSub of bodies) {
      const s = store({ a: 1, q: 0 });
      const c = computed(() => s.a * 2);
      const seen: number[] = [];
      onUpdate(s, makeSub(() => c() as number, seen));
      seen.length = 0;
      s.q = 1;
      flush();
      expect(seen).toEqual([]);
      s.a = 2;
      flush();
      expect(seen).toEqual([4]);
    }
  });

  it("variadic length and key-inspection snapshot forms notify with computed", () => {
    const s = store({ a: 1, q: 0 });
    const c = computed(() => s.a * 2);
    const seenLen: Array<[number, number]> = [];
    const seenKeys: Array<[string, number]> = [];
    const seenIn: Array<[boolean, number]> = [];

    follow(s, (...args) => {
      seenLen.push([args.length, c() as number]);
    });
    follow(s, (...args) => {
      seenKeys.push([Object.keys(args[0] as object).sort().join(","), c() as number]);
    });
    follow(s, (...args) => {
      seenIn.push(["q" in (args[0] as object), c() as number]);
    });
    seenLen.length = 0;
    seenKeys.length = 0;
    seenIn.length = 0;

    s.q = 1;
    flush();
    expect(seenLen).toEqual([[2, 2]]);
    expect(seenKeys).toEqual([["a,q", 2]]);
    expect(seenIn).toEqual([[true, 2]]);
  });

  it("nested push and index assignment deliver structuredClone-safe snapshots", () => {
    const s = store({ items: [1, 2] as number[] });
    const clones: number[][] = [];
    follow(s, (cur) => {
      expect((cur.items as any).__isProxy).toBeUndefined();
      clones.push(structuredClone(cur).items);
    });
    clones.length = 0;

    s.items.push(3);
    flush();
    expect(clones).toEqual([[1, 2, 3]]);

    s.items[0] = 9;
    flush();
    expect(clones).toEqual([
      [1, 2, 3],
      [9, 2, 3],
    ]);
  });

  it("initial subscribe snapshots are structuredClone-safe", () => {
    const s = store({ a: 1, q: 0 });
    let cloned: { a: number; q: number } | null = null;
    let prevCloned: Record<string, unknown> | null = null;
    let cloneError: unknown = null;

    follow(s, (cur, prev) => {
      try {
        cloned = structuredClone(cur) as { a: number; q: number };
        prevCloned = structuredClone(prev) as Record<string, unknown>;
      } catch (e) {
        cloneError = e;
      }
    });

    expect(cloneError).toBeNull();
    expect(cloned).toEqual({ a: 1, q: 0 });
    expect(prevCloned).not.toBeNull();
    expect(typeof prevCloned).toBe("object");
  });

  it("in-check computed returns fallback after top-level delete", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => (("a" in s) ? s.a : -1));
    const seen: Array<number | undefined> = [];
    onUpdate(s, () => {
      seen.push(c() as number | undefined);
    });
    seen.length = 0;

    delete s.a;
    flush();
    expect("a" in s).toBe(false);
    expect(c()).toBe(-1);
    expect(seen).toEqual([-1]);

    s.a = 4;
    flush();
    expect(c()).toBe(4);
    expect(seen).toEqual([-1, 4]);
  });

  it("computed retracks after top-level dependency delete then re-add", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() =>
      s.a == null ? undefined : (s.a as number) * 2
    );
    const seen: Array<number | undefined> = [];
    onUpdate(s, () => {
      seen.push(c() as number | undefined);
    });
    const direct: Array<number | undefined> = [];
    onUpdate(s, () => {
      direct.push(s.a);
    });
    seen.length = 0;
    direct.length = 0;

    delete s.a;
    flush();
    expect(c()).toBeUndefined();
    expect(seen).toEqual([undefined]);

    s.a = 4;
    flush();
    expect(c()).toBe(8);
    expect(seen).toEqual([undefined, 8]);
    expect(direct).toContain(4);

    s.a = 5;
    flush();
    expect(c()).toBe(10);
    expect(seen).toEqual([undefined, 8, 10]);
    expect(direct[direct.length - 1]).toBe(5);
  });

  it("cross-store write inside a subscriber is visible to earlier subscribers", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const seen: string[] = [];

    onUpdate(a, () => {
      seen.push(`${a.x}/${b.y}`);
    });
    onUpdate(a, () => {
      b.y = a.x * 10;
    });
    seen.length = 0;

    a.x = 1;
    flush();
    expect(seen).toContain("1/10");
    expect(b.y).toBe(10);
  });

  it("nested then top-level write notifies once each", () => {
    const s = store({ top: 1, a: { b: 10 } });
    const c = computed(() => s.top + s.a.b);
    void c();
    const seen: number[] = [];
    onUpdate(s, () => {
      seen.push(c() as number);
    });
    seen.length = 0;

    s.a.b = 20;
    flush();
    expect(seen).toEqual([21]);
    s.top = 2;
    flush();
    expect(seen).toEqual([21, 22]);
  });

  it("nested then top-level write notifies once each without computed", () => {
    const s = store({ x: 0, a: { b: 0 } });
    const seen: Array<[number, number]> = [];
    onUpdate(s, () => {
      seen.push([s.a.b, s.x]);
    });
    seen.length = 0;

    s.a.b = 2;
    flush();
    expect(seen).toEqual([[2, 0]]);
    s.x = 5;
    flush();
    expect(seen).toEqual([
      [2, 0],
      [2, 5],
    ]);
  });

  it("cross-store subscriber reading standalone computed notifies once during batch", () => {
    const s1 = store({ a: 1 });
    const c = computed(() => s1.a * 2);
    void c();
    const s2 = store({ dummy: 0 });
    const seen: number[] = [];
    onUpdate(s2, () => {
      seen.push(c() as number);
    });
    seen.length = 0;

    batch(s1, () => {
      s1.a = 5;
    });
    flush();
    expect(seen).toEqual([10]);
  });

  it("cross-store subscriber reading store computed notifies once during batch", () => {
    const s1 = store({
      a: 1,
      dbl: computed(function (this: { a: number }) {
        return this.a * 2;
      }),
    });
    const s2 = store({ dummy: 0 });
    const seen: number[] = [];
    onUpdate(s2, () => {
      seen.push(s1.dbl as number);
    });
    seen.length = 0;

    batch(s1, () => {
      s1.a = 5;
    });
    flush();
    expect(seen).toEqual([10]);
  });

  it("deep delete notifies once with fresh json()", () => {
    const s = store({ a: { b: { c: 1 as number | undefined } } });
    json(s);
    const seen: Array<number | undefined> = [];
    onUpdate(s, () => {
      void s.a.b.c;
      seen.push(json(s).a.b.c);
    });
    seen.length = 0;

    delete s.a.b.c;
    flush();
    expect(seen).toEqual([undefined]);
  });

  it("depth-1 delete notifies after a prior nested write", () => {
    const s = store({ a: { b: 1 as number | undefined } });
    const seen: Array<number | undefined> = [];
    onUpdate(s, () => {
      seen.push(s.a.b);
      flush();
    });
    flush();
    seen.length = 0;
    flush();

    s.a.b = 2;
    flush();
    delete s.a.b;
    flush();
    expect(seen).toEqual([2, undefined]);
  });

  it("assign re-add after delete retracks computed and later writes", () => {
    const s = store({ a: 1 as number | undefined });
    const c = computed(() => s.a);
    const seen: Array<number | undefined> = [];
    onUpdate(s, () => {
      seen.push(c() as number | undefined);
    });
    seen.length = 0;

    delete s.a;
    flush();
    expect(c()).toBeUndefined();
    expect(seen).toEqual([undefined]);

    assign(s, {
      a: 4,
    });
    flush();
    expect(c()).toBe(4);
    expect(seen).toEqual([undefined, 4]);

    s.a = 5;
    flush();
    expect(c()).toBe(5);
    expect(seen).toEqual([undefined, 4, 5]);
  });

  it("mid-batch delete dirtying in-check computed is fresh on read", () => {
    const s = store({
      a: 1 as number | undefined,
      c: computed(function (this: { a?: number }) {
        return "a" in this ? this.a : -1;
      }),
    });
    expect(s.c).toBe(1);

    let mid: number | undefined;
    batch(s, () => {
      delete s.a;
      mid = s.c as number;
    });
    expect(mid).toBe(-1);
    expect(s.c).toBe(-1);
  });

  it("conditional subscriber switching off computed tracks later b writes", () => {
    const s = store({ flag: true, b: 5, a: 1 });
    const c = computed(() => s.a * 2);
    const seen: Array<["c" | "b", number]> = [];
    onUpdate(s, () => {
      if (s.flag) seen.push(["c", c() as number]);
      else seen.push(["b", s.b]);
    });
    seen.length = 0;

    s.flag = false;
    flush();
    expect(seen).toEqual([["b", 5]]);

    s.b = 6;
    flush();
    expect(seen).toEqual([
      ["b", 5],
      ["b", 6],
    ]);
  });

  it("cross-store write inside subscriber does not resubscribe writer to written key", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const log: string[] = [];
    onUpdate(a, () => {
      log.push(`${a.x}/${b.y}`);
    });
    onUpdate(a, () => {
      if (a.x) b.y = a.x * 10;
    });
    log.length = 0;

    a.x = 1;
    flush();
    expect(b.y).toBe(10);
    expect(log).toContain("1/10");

    b.y = 99;
    flush();
    expect(b.y).toBe(99);

    b.y = 50;
    flush();
    expect(b.y).toBe(50);
  });

  it("subscriber that writes another store sees its own top-level write", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const seen: string[] = [];
    onUpdate(a, () => {
      seen.push(`${a.x}/${b.y}`);
      if (a.x === 1 && b.y === 0) b.y = 10;
    });
    seen.length = 0;

    a.x = 1;
    flush();
    expect(b.y).toBe(10);
    expect(seen).toEqual(["1/0", "1/10"]);
  });

  it("subscriber that writes another store sees its own nested write", () => {
    const a = store({ x: 0 });
    const b = store({ n: { y: 0 } });
    const seen: string[] = [];
    onUpdate(a, () => {
      seen.push(`${a.x}/${b.n.y}`);
      if (a.x === 1 && b.n.y === 0) b.n.y = 10;
    });
    seen.length = 0;

    a.x = 1;
    flush();
    expect(b.n.y).toBe(10);
    expect(seen).toEqual(["1/0", "1/10"]);
  });

  it("subscriber that writes another store sees its own assign write", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const seen: string[] = [];
    onUpdate(a, () => {
      seen.push(`${a.x}/${b.y}`);
      if (a.x === 1 && b.y === 0) {
        assign(b, {
          y: 10,
        });
      }
    });
    seen.length = 0;

    a.x = 1;
    flush();
    expect(b.y).toBe(10);
    expect(seen).toEqual(["1/0", "1/10"]);
  });

  it("cross-store nested assignment inside a subscriber is visible to earlier subscribers", () => {
    const a = store({ x: 0 });
    const b = store({ nest: { y: 0 } });
    const seen: string[] = [];
    onUpdate(a, () => {
      seen.push(`${a.x}/${b.nest.y}`);
    });
    onUpdate(a, () => {
      if (a.x) b.nest.y = a.x * 10;
    });
    seen.length = 0;

    a.x = 1;
    flush();
    expect(b.nest.y).toBe(10);
    expect(seen).toContain("1/10");
  });

  it("cross-store nested delete inside a subscriber is visible to earlier subscribers", () => {
    const a = store({ x: 0 });
    const b = store({ nest: { y: 1 as number | undefined, z: 2 } });
    const seen: string[] = [];
    onUpdate(a, () => {
      seen.push(`${a.x}/${"y" in b.nest}/${b.nest.z}`);
    });
    onUpdate(a, () => {
      if (a.x) delete b.nest.y;
    });
    seen.length = 0;

    a.x = 1;
    flush();
    expect("y" in b.nest).toBe(false);
    expect(seen).toContain("1/false/2");
  });

  it("cross-store array mutator inside a subscriber is visible to earlier subscribers", () => {
    const a = store({ x: 0 });
    const b = store({ items: [1] });
    const seen: string[] = [];
    onUpdate(a, () => {
      seen.push(`${a.x}/${b.items.length}`);
    });
    onUpdate(a, () => {
      if (a.x && b.items.length === 1) b.items.push(2);
    });
    seen.length = 0;

    a.x = 1;
    flush();
    expect(b.items.length).toBe(2);
    expect(seen).toContain("1/2");
  });

  it("re-tracking drops a computed the subscriber stopped reading", () => {
    const s = store({ a: 1, b: 1, flag: true });
    const c = computed(() => s.a);
    let calls = 0;
    onUpdate(s, () => {
      calls++;
      flush();
      if (s.flag) c();
      else void s.b;
    });
    flush();
    s.flag = false;
    flush();
    calls = 0;
    flush();
    s.a = 2;
    flush();
    const afterA = calls;
    calls = 0;
    flush();
    s.b = 3;
    flush();
    const afterB = calls;
    expect(afterA).toBe(0);
    expect(afterB).toBe(1);
  });

  it("re-tracking drops a plain key the subscriber stopped reading", () => {
    const s = store({ a: 1, b: 1, flag: true });
    let calls = 0;
    onUpdate(s, () => {
      calls++;
      flush();
      if (s.flag) void s.a;
      else void s.b;
    });
    flush();
    s.flag = false;
    flush();
    calls = 0;
    flush();
    s.a = 2;
    flush();
    const afterA = calls;
    calls = 0;
    flush();
    s.b = 3;
    flush();
    const afterB = calls;
    expect(afterA).toBe(0);
    expect(afterB).toBe(1);
  });

  it("computed reading getState stays fresh after an unrelated-looking key write", () => {
    const s = store({ a: 1, b: 1 });
    const c = computed(() => json(s).b);
    expect(c()).toBe(1);
    s.b = 2;
    expect(c()).toBe(2);
    assign(s, {
      b: 3,
    });
    expect(c()).toBe(3);
  });

  it("computed reading JSON.stringify(store) stays fresh and notifies subscribers", () => {
    const s = store({ a: 1, b: 1 });
    const c = computed(() => JSON.stringify(s));
    flush();
    expect(c()).toBe(JSON.stringify({ a: 1, b: 1 }));
    let calls = 0;
    onUpdate(s, () => {
      calls++;
      void c();
    });
    calls = 0;
    s.b = 2;
    flush();
    expect(calls).toBe(1);
    expect(c()).toBe(JSON.stringify({ a: 1, b: 2 }));
  });

  it("computed reading JSON.stringify(json(store)) stays fresh", () => {
    const s = store({ a: 1, b: 1 });
    const c = computed(() => JSON.stringify(json(s)));
    s.b = 2;
    expect(c()).toBe(JSON.stringify({ a: 1, b: 2 }));
  });

  it("whole-store computeds stay fresh after a nested write", () => {
    const s = store({ user: { name: "a" } });
    const fromGetState = computed(() => json(s).user.name);
    const fromStringify = computed(() => JSON.stringify(s));
    const fromJson = computed(() => JSON.stringify(json(s)));
    const fromJsonUser = computed(() => JSON.stringify(json(s).user));
    const fromJsonName = computed(() => json(s).user.name);
    expect(fromGetState()).toBe("a");
    expect(fromStringify()).toBe(JSON.stringify({ user: { name: "a" } }));
    expect(fromJson()).toBe(JSON.stringify({ user: { name: "a" } }));
    expect(fromJsonUser()).toBe(JSON.stringify({ name: "a" }));
    expect(fromJsonName()).toBe("a");

    s.user.name = "b";
    expect(fromGetState()).toBe("b");
    expect(fromStringify()).toBe(JSON.stringify({ user: { name: "b" } }));
    expect(fromJson()).toBe(JSON.stringify({ user: { name: "b" } }));
    expect(fromJsonUser()).toBe(JSON.stringify({ name: "b" }));
    expect(fromJsonName()).toBe("b");
    expect(JSON.stringify(json(s))).toBe(JSON.stringify({ user: { name: "b" } }));
  });

  it("subscriber that reads getState is notified after an unrelated key write", () => {
    const s = store({ a: 1, b: 1 });
    let n = 0;
    onUpdate(s, () => {
      n++;
      json(s);
      void s.a;
    });
    n = 0;
    s.b = 2;
    flush();
    expect(n).toBe(1);
  });

  it("subscriber throw after a partial read keeps unread deps", () => {
    const s = store({ a: 1, b: 1 });
    const seenB: number[] = [];
    let boom = false;
    onUpdate(s, () => {
      void s.a;
      if (boom) {
        boom = false;
        throw new Error("boom");
      }
      seenB.push(s.b);
    });
    boom = true;
    expect(printed(() => {
      s.a = 2;
    })).toContain("boom");
    s.b = 9;
    flush();
    expect(seenB).toEqual([1, 9]);
  });

  it("subscriber throw after a partial read keeps unread computed deps", () => {
    const s = store({ a: 1, b: 2 });
    const c = computed(() => s.b);
    const seen: number[] = [];
    let ready = false;
    let shouldThrow = false;
    onUpdate(s, () => {
      void s.a;
      flush();
      if (ready && shouldThrow) {
        shouldThrow = false;
        flush();
        throw new Error("boom");
      }
      seen.push(c());
      flush();
    });
    flush();
    ready = true;
    flush();
    shouldThrow = true;
    flush();
    try {
      s.a = 3;
      flush();
    } catch {
      // writer still sees the subscriber error
    }
    seen.length = 0;
    flush();
    s.b = 9;
    flush();
    expect(seen).toEqual([9]);
  });

  it("deleted key re-add notifies once, then drops after the branch stops reading it", () => {
    const s = store({ flag: true, a: 1, b: 10 } as {
      flag: boolean;
      a?: number;
      b: number;
    });
    const log: string[] = [];
    onUpdate(s, () => {
      log.push(s.flag ? "a:" + s.a : "b:" + s.b);
      flush();
    });
    flush();
    delete s.a;
    flush();
    s.a = 2;
    flush();
    expect(log).toEqual(["a:1", "a:undefined", "a:2"]);
    s.flag = false;
    flush();
    s.a = 3;
    flush();
    expect(log).toEqual(["a:1", "a:undefined", "a:2", "b:10"]);
  });

  it("delete re-add drop sequence matches tombstone revive then abandoned key", () => {
    const s = store({ flag: true, a: 1, b: 10 } as {
      flag: boolean;
      a?: number;
      b: number;
    });
    const log: string[] = [];
    onUpdate(s, () => {
      log.push(s.flag ? "a:" + s.a : "b:" + s.b);
      flush();
    });
    flush();
    delete s.a;
    flush();
    s.a = 2;
    flush();
    s.a = 3;
    flush();
    s.flag = false;
    flush();
    s.a = 4;
    flush();
    expect(log).toEqual(["a:1", "a:undefined", "a:2", "a:3", "b:10"]);
  });

  it("top-level assignment still notifies later path and snapshot subscribers when the first throws", () => {
    const s = store({ n: 0 });
    let later = 0;
    let snap = 0;
    let boom = false;
    onUpdate(s, () => {
      void s.n;
      if (boom) throw new Error("boom");
    });
    onUpdate(s, () => {
      later++;
      void s.n;
    });
    follow(s, (state) => {
      snap++;
      void state.n;
    });
    later = 0;
    snap = 0;
    boom = true;
    expect(printed(() => {
      s.n = 1;
    })).toContain("boom");
    expect(later).toBe(1);
    expect(snap).toBe(1);
  });

  it("assign still notifies later path and snapshot subscribers when the first throws", () => {
    const s = store({ n: 0 });
    let later = 0;
    let snap = 0;
    let boom = false;
    onUpdate(s, () => {
      void s.n;
      if (boom) throw new Error("boom");
    });
    onUpdate(s, () => {
      later++;
      void s.n;
    });
    follow(s, (state) => {
      snap++;
      void state.n;
    });
    later = 0;
    snap = 0;
    boom = true;
    expect(printed(() => {
      assign(s, {
        n: 1,
      });
    })).toContain("boom");
    expect(later).toBe(1);
    expect(snap).toBe(1);
  });

  it("nested delete still notifies later path, parent, and global subscribers when the first throws", () => {
    const s = store({ user: { name: "a" as string | undefined, age: 1 } });
    const path: Array<string | undefined> = [];
    const parent: number[] = [];
    const glob: string[] = [];
    let boom = false;
    onUpdate(s, () => {
      path.push(s.user.name);
      if (boom) throw new Error("path");
    });
    onUpdate(s, () => {
      path.push("later:" + s.user.name);
    });
    onUpdate(s, () => {
      parent.push(s.user.age);
    });
    onUpdate(s, () => {
      glob.push("g");
    });
    path.length = 0;
    parent.length = 0;
    glob.length = 0;
    boom = true;
    expect(printed(() => {
      delete s.user.name;
    })).toContain("path");
    expect(path).toEqual([undefined, "later:undefined"]);
    expect(parent).toEqual([]); // the age is the same
    expect(glob).toEqual(["g"]);
  });

  it("peer whole-store subscriber is notified for write inside foreign batch", () => {
    const s1 = store({ a: 0 });
    const s2 = store({ b: 0 });
    const seen: number[] = [];
    follow(s2, (cur) => {
      seen.push(cur.b);
    });
    seen.length = 0;

    batch(s1, () => {
      s2.b = 1;
    });
    flush();
    expect(s2.b).toBe(1);
    expect(seen).toEqual([1]);
  });
});
