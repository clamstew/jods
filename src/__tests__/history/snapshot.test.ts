import { describe, it, expect } from "vitest";
import { snapshot } from "../../history/snapshot";
import { history } from "../../history";
import { store } from "../../core/store";

const viaJson = (v: any) => JSON.parse(JSON.stringify(v));

/** Small seeded generator, so a failure can be replayed. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

class Point {
  constructor(public x: number, private hidden = () => 1) {}
}

function value(r: () => number, depth = 0): any {
  const n = Math.floor(r() * (depth > 3 ? 14 : 20));
  const leaves = [
    0, 1, -0, NaN, Infinity, "", "a", true, false, null, undefined, () => 1,
    new Date(0), new Point(2),
  ];
  if (n < leaves.length) return leaves[n];
  if (n === 14) return { toJSON: () => ({ t: 1 }) };
  if (n < 17)
    return Array.from({ length: Math.floor(r() * 4) }, () => value(r, depth + 1));
  const out: any = {};
  for (let i = Math.floor(r() * 4); i--; )
    out["kabc"[Math.floor(r() * 4)]] = value(r, depth + 1);
  return out;
}

describe("history snapshot()", () => {
  it("gives the same text as JSON for random states, with and without a base", () => {
    for (let seed = 1; seed <= 3000; seed++) {
      const r = rng(seed);
      const a = { s: value(r), t: value(r) };
      const b = r() < 0.5 ? { ...a, s: value(r) } : { t: value(r), s: a.s };
      const first = snapshot(a);
      expect(JSON.stringify(first)).toBe(JSON.stringify(viaJson(a)));
      const frozen = JSON.stringify(first);
      const next = snapshot(b, first);
      expect(JSON.stringify(next), `seed ${seed}`).toBe(JSON.stringify(viaJson(b)));
      expect(next).toEqual(viaJson(b));
      expect(JSON.stringify(first)).toBe(frozen); // base is never edited
      expect(next === first).toBe(JSON.stringify(viaJson(b)) === frozen);
    }
  });

  it("throws like JSON for cycles and bigint", () => {
    const loop: any = { a: 1 };
    loop.self = loop;
    expect(() => snapshot(loop)).toThrow(TypeError);
    expect(() => snapshot({ a: BigInt(1) })).toThrow(TypeError);
  });
});

describe("history entries", () => {
  it("share unchanged parts and stay detached from the store", () => {
    const s = store({ rows: [{ n: 0 }, { n: 0 }] });
    const h = history(s);
    s.rows[1].n = 1;
    s.rows[0].n = 2;
    const [a, b, c] = h.getEntries().map((e: any) => e.state);
    expect([a, b, c]).toEqual([
      { rows: [{ n: 0 }, { n: 0 }] },
      { rows: [{ n: 0 }, { n: 1 }] },
      { rows: [{ n: 2 }, { n: 1 }] },
    ]);
    expect(b.rows[0]).toBe(a.rows[0]);
    expect(c.rows[1]).toBe(b.rows[1]);
    h.undo();
    s.rows[0].n = 9;
    expect(a).toEqual({ rows: [{ n: 0 }, { n: 0 }] });
    expect(b).toEqual({ rows: [{ n: 0 }, { n: 1 }] });
  });

  it("does not record a write that brings the store back to the entry", () => {
    const s: any = store({ a: 1 });
    const h = history(s);
    s.b = 2;
    h.travelTo(0);
    const count = h.getEntries().length;
    delete s.b;
    expect(s.b).toBeUndefined();
    expect(h.getEntries()).toHaveLength(count);
  });

  it("keeps a data key named __proto__ as plain data", () => {
    const v = JSON.parse('{"__proto__": {"isAdmin": true}, "x": 1}');
    const old = JSON.parse('{"__proto__": {"isAdmin": true}, "x": 0}');
    for (const prev of [undefined, old, { x: 1 }]) {
      const out = snapshot(v, prev);
      expect(Object.keys(out)).toEqual(["__proto__", "x"]);
      expect(out.isAdmin).toBeUndefined();
      expect(JSON.stringify(out)).toBe(JSON.stringify(v));
    }
  });
});
