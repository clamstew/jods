import { describe, it, expect } from "vitest";
import { batch } from "../../../batch/index";
import { store } from "../../../core/store";
import { computed } from "../../../computed";
import { json } from "../../../json";

/**
 * Second-wave review repros (Opus/Gemini/Grok on the perf stack tip).
 * Earlier wave lives in stack-review-repros.test.ts.
 */
describe("stack review repros (wave 2)", () => {
  it("first nested write notifies key tracker once", () => {
    const s = store({ a: { v: 0 } });
    let c = 0;
    const calls: number[] = [];
    s.subscribe(() => {
      void s.a.v;
      c++;
    });
    for (let i = 1; i <= 5; i++) {
      c = 0;
      s.a.v = i;
      calls.push(c);
    }
    expect(calls).toEqual([1, 1, 1, 1, 1]);
  });

  it("first array push notifies once", () => {
    const s = store({ items: [] as number[] });
    let c = 0;
    const calls: number[] = [];
    s.subscribe(() => {
      void s.items;
      c++;
    });
    c = 0;
    s.items.push(1);
    calls.push(c);
    c = 0;
    s.items.push(2);
    calls.push(c);
    expect(calls).toEqual([1, 1]);
  });

  it("setState notifies once for one or many keys", () => {
    const s = store({ a: 1, b: 1 });
    let c = 0;
    s.subscribe(() => {
      void s.a;
      void s.b;
      c++;
    });
    c = 0;
    s.setState({ a: 2, b: 2 });
    expect(c).toBe(1);

    const s2 = store({ a: 1, b: 1 });
    let c2 = 0;
    s2.subscribe(() => {
      void s2.a;
      c2++;
    });
    c2 = 0;
    s2.setState({ a: 2 });
    expect(c2).toBe(1);
  });

  it("computed assigned to plain key is stored and settable", () => {
    const s = store({ a: 1, b: 2, sum: 0 });
    const c = computed(() => s.a + s.b);
    (c as any).set = function (this: { a: number }, v: number) {
      this.a = v;
    };
    s.sum = c;
    expect(typeof s.getState().sum).toBe("function");
    s.sum = 10;
    expect(s.a).toBe(10);

    const s2 = store({ a: 1, b: 2, sum: 0 });
    const c2 = computed(() => 1);
    (c2 as any).set = function (this: { b: number }, v: number) {
      this.b = v;
    };
    batch(s2, () => {
      s2.sum = c2;
    });
    expect(typeof s2.getState().sum).toBe("function");
    s2.sum = 7;
    expect(s2.b).toBe(7);
  });

  it("write during batch flush notifies deps of the written key", () => {
    const s = store({ a: 1, b: 1 });
    let bn = 0;
    s.subscribe((st) => {
      void s.a;
      if (st.a === 2) s.b = 99;
    });
    s.subscribe(() => {
      void s.b;
      bn++;
    });
    bn = 0;
    batch(s, () => {
      s.a = 2;
    });
    expect(s.b).toBe(99);
    expect(bn).toBeGreaterThanOrEqual(1);
  });

  it("after throwing subscriber, later notifies show current state", () => {
    const s = store({ a: 1, b: 1 });
    let globalSnap: { a: number; b: number } | undefined;
    s.subscribe(() => {
      void s.a;
      if (s.a === 2) throw new Error("boom");
    });
    s.subscribe((st) => {
      globalSnap = { a: st.a, b: st.b };
    });
    expect(() => {
      s.a = 2;
    }).toThrow("boom");
    s.b = 2;
    expect(globalSnap).toEqual({ a: 2, b: 2 });
  });

  it("write inside subscriber is visible to other subscribers", () => {
    const s = store({ a: 1, b: 1 });
    const log: Array<{ a: number; b: number }> = [];
    s.subscribe(() => {
      void s.a;
      if (s.a === 2) s.b = 99;
    });
    s.subscribe((st) => {
      log.push({ a: st.a, b: st.b });
    });
    s.a = 2;
    const last = log[log.length - 1];
    expect(last).toEqual({ a: 2, b: 99 });
  });

  it('"__isProxy" in nested is true', () => {
    const s = store({ nested: { x: 1 } });
    expect("__isProxy" in s.nested).toBe(true);
    expect((s.nested as any).__isProxy).toBe(true);
  });

  it("cyclic nested object write does not hang", () => {
    const s = store({ a: {} as { self?: any; x?: number } });
    s.a.self = s.a;
    s.a.self.x = 1;
    expect(s.a.x).toBe(1);
  });

  it("setState stores raw values, not proxies", () => {
    const s = store({ a: { v: 1 }, b: { v: 2 } });
    s.setState({ a: s.b });
    const raw = s.getState().a as { v: number; __isProxy?: boolean };
    expect(raw.__isProxy).toBeUndefined();
    expect(raw.v).toBe(2);
  });

  it("keeps wave-1 fixes: batch deps, top-level once, dual-root json", () => {
    const s = store({ a: 1, b: 1 });
    let n = 0;
    s.subscribe(() => {
      void s.a;
      n++;
    });
    n = 0;
    batch(s, () => {
      s.b = 3;
    });
    expect(n).toBe(0);

    const s2 = store({ show: false });
    let c = 0;
    s2.subscribe(() => {
      void s2.show;
      c++;
    });
    const counts: number[] = [];
    for (let i = 0; i < 5; i++) {
      c = 0;
      s2.show = !s2.show;
      counts.push(c);
    }
    expect(counts).toEqual([1, 1, 1, 1, 1]);

    const s3 = store({ a: { v: 0 }, b: { v: 0 } });
    json(s3);
    s3.a.v = 1;
    s3.b.v = 1;
    const j = json(s3);
    expect(j.a.v).toBe(1);
    expect(j.b.v).toBe(1);
  });
});
