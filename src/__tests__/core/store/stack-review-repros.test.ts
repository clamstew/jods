import { describe, it, expect } from "vitest";
import { store } from "../../../core/store";
import { json } from "../../../core/json";

describe("stack review repros", () => {
  it("batch should not notify unrelated deps", () => {
    const s = store({ a: 1, b: 1 });
    let n = 0;
    s.subscribe(() => {
      void s.a;
      n++;
    });
    n = 0;
    s.b = 2;
    expect(n).toBe(0);
    s.batch(() => {
      s.b = 3;
    });
    expect(n).toBe(0);
  });

  it("first write should not double-fire key tracker", () => {
    const s = store({ show: false, n: 0 });
    let c = 0;
    const counts: number[] = [];
    s.subscribe(() => {
      void s.show;
      c++;
    });
    for (let i = 0; i < 5; i++) {
      const before = c;
      s.show = !s.show;
      counts.push(c - before);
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
    s.subscribe(() => {
      void s.user;
      n++;
    });
    n = 0;
    s.batch(() => {
      s.user.age = 2;
    });
    expect(n).toBe(1);
    n = 0;
    s.batch(() => {
      s.other = 1;
    });
    expect(n).toBe(0);
  });
});
