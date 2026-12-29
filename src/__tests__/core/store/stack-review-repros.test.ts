import { describe, it, expect, beforeEach } from "vitest";
import { batch } from "../../../batch/index";
import { store } from "../../../core/store";
import { json } from "../../../json";
import { computed } from "../../../computed";
import { resetBatchState } from "../../../test/engineTestUtils";
import { flush, onUpdate } from "../../../index";

describe("stack review repros", () => {
  beforeEach(() => {
    resetBatchState();
  });

  it("batch should not notify unrelated deps", () => {
    const s = store({ a: 1, b: 1 });
    let n = 0;
    onUpdate(s, () => {
      void s.a;
      n++;
    });
    n = 0;
    s.b = 2;
    flush();
    expect(n).toBe(0);
    batch(s, () => {
      s.b = 3;
    });
    flush();
    expect(n).toBe(0);
  });

  it("batch notifies computed-only subscriber once with fresh value", () => {
    // Regression from #97 nestedRoots-only catch-up: computed-only deps
    // live on computed.subscribers, not root signals.
    const s = store({
      a: 1,
      b: 4,
      sum: computed(function (this: { a: number; b: number }) {
        return this.a + this.b;
      }),
    });
    let n = 0;
    let last: number | undefined;
    onUpdate(s, () => {
      last = s.sum as number;
      n++;
    });
    expect(n).toBe(1);
    expect(last).toBe(5);
    n = 0;
    batch(s, () => {
      s.a = 4;
    });
    flush();
    expect(n).toBe(1);
    expect(last).toBe(8);
    expect(s.sum).toBe(8);
  });

  it("batch computed notify does not wake unrelated key or computed trackers", () => {
    const s = store({
      a: 1,
      b: 2,
      c: 3,
      sum: computed(function (this: { a: number; b: number }) {
        return this.a + this.b;
      }),
      other: computed(function (this: { c: number }) {
        return this.c * 10;
      }),
    });
    let sumN = 0;
    let otherN = 0;
    let keyN = 0;
    let lastSum: number | undefined;
    onUpdate(s, () => {
      lastSum = s.sum as number;
      sumN++;
    });
    onUpdate(s, () => {
      void s.other;
      otherN++;
    });
    onUpdate(s, () => {
      void s.c;
      keyN++;
    });
    sumN = 0;
    otherN = 0;
    keyN = 0;
    batch(s, () => {
      s.a = 4;
    });
    flush();
    expect(sumN).toBe(1);
    expect(lastSum).toBe(6);
    expect(otherN).toBe(0);
    expect(keyN).toBe(0);
  });

  it("batch of multiple writes still notifies computed-only subscriber once", () => {
    const s = store({
      a: 1,
      b: 4,
      sum: computed(function (this: { a: number; b: number }) {
        return this.a + this.b;
      }),
    });
    let n = 0;
    let last: number | undefined;
    onUpdate(s, () => {
      last = s.sum as number;
      n++;
    });
    n = 0;
    batch(s, () => {
      s.a = 2;
      s.b = 6;
      s.a = 4;
    });
    flush();
    expect(n).toBe(1);
    expect(last).toBe(10);
  });

  it("first write should not double-fire key tracker", () => {
    const s = store({ show: false, n: 0 });
    let c = 0;
    const counts: number[] = [];
    onUpdate(s, () => {
      void s.show;
      flush();
      c++;
      flush();
    });
    flush();
    for (let i = 0; i < 5; i++) {
      const before = c;
      s.show = !s.show;
      flush();
      counts.push(c - before);
      flush();
    }
    expect(counts).toEqual([1, 1, 1, 1, 1]);
  });

  it("dual-root json keeps both nested writes", () => {
    const s = store({ a: { v: 0 }, b: { v: 0 } });
    void json(s);
    s.a.v = 1;
    s.b.v = 1;
    const snap = json(s) as any;
    expect(snap.a.v).toBe(1);
    expect(snap.b.v).toBe(1);
  });

  it("batch nested notifies root-key tracker once, not unrelated", () => {
    const s = store({ user: { age: 1 }, other: 0 });
    let n = 0;
    onUpdate(s, () => {
      void s.user.age;
      n++;
    });
    n = 0;
    batch(s, () => {
      s.user.age = 2;
    });
    flush();
    expect(n).toBe(1);
    n = 0;
    batch(s, () => {
      s.other = 1;
    });
    flush();
    expect(n).toBe(0);
  });
});
