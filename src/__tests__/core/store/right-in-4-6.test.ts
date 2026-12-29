import { describe, expect, it, vi } from "vitest";
import { json, onUpdate, store, flush } from "../../../index";
import { diff } from "../../../diff";
import { batch, beginBatch, commitBatch } from "../../../batch";

const make = () => {
  const inner = store({ z: 0, q: [{ v: 1 }] });
  return store({
    items: [{ t: "a", o: { v: 1 } }, { t: "b", o: { v: 1 } }],
    user: { name: "x" },
    inner,
    ui: { inner },
    n: 0,
  });
};
type S = ReturnType<typeof make>;
/** How often a subscriber that does `read` runs because of `write`. */
const runs = (read: (s: S) => unknown, write: (s: S) => void) => {
  const s = make();
  const fn = vi.fn(() => void read(s));
  onUpdate(s, fn);
  fn.mockClear();
  write(s);
  flush();
  return fn.mock.calls.length;
};

describe("a store inside a store", () => {
  it("who follows the outer one as a whole hears of the inner one", () => {
    expect(runs(() => 0, (s) => s.ui.inner.z++)).toBe(1);
    expect(runs((s) => json(s), (s) => s.ui.inner.q[0].v++)).toBe(1);
    expect(runs((s) => s.inner.z, (s) => s.ui.inner.z++)).toBe(1);
  });
  it("who only took it does not", () => {
    expect(runs((s) => s.inner, (s) => s.inner.z++)).toBe(0);
  });
});

describe("code that is right in 4.6: a subscriber that writes", () => {
  it("runs once more when it changes what it read, not again and again", () => {
    const s = store({ runs: 0, x: 0 });
    onUpdate(s, () => (s.runs = s.runs + 1));
    expect(s.runs).toBe(1);
    s.x = 1; // not read
    expect(s.runs).toBe(1);
    s.runs = 100;
    expect(s.runs).toBe(102);
    s.runs = 200;
    expect(s.runs).toBe(202);
  });

  it("two that change what the other one read come to an end", () => {
    const s = store({ a: 0, b: 0 });
    let first = 0, second = 0;
    onUpdate(s, () => (first++, (s.b = s.a + 1)));
    onUpdate(s, () => (second++, (s.a = s.b + 1)));
    s.a = 100;
    expect([first, second, s.a, s.b]).toEqual([4, 3, 104, 103]);
  });

  it("reads right after its write what another one made of it", () => {
    const s = store({ a: 0 });
    const other = store({ v: 0, double: 0 });
    const seen: number[] = [];
    onUpdate(other, () => (other.double = other.v * 2));
    onUpdate(s, () => {
      other.v = s.a;
      seen.push(other.double);
    });
    s.a = 7;
    expect(seen).toEqual([0, 14]);
  });
});

describe("code that is right in 4.6: batch()", () => {
  it("does not hold the subscribers of another store", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0, double: 0 });
    const seen: number[] = [];
    onUpdate(a, () => void seen.push(a.x));
    onUpdate(b, () => (b.double = b.y * 2));
    batch(a, () => {
      a.x = 1;
      b.y = 5;
      expect(b.double).toBe(10);
      a.x = 2;
    });
    expect(seen).toEqual([0, 2]);
  });

  it("each store waits for its own commit", () => {
    const a = store({ x: 0 });
    const b = store({ y: 0 });
    const log: string[] = [];
    onUpdate(a, () => void log.push("a" + a.x));
    onUpdate(b, () => void log.push("b" + b.y));
    beginBatch(a);
    beginBatch(b);
    a.x = b.y = 1;
    commitBatch();
    log.push("-");
    commitBatch();
    expect(log).toEqual(["a0", "b0", "b1", "-", "a1"]);
  });
});

it("what changed, also deep inside and in a batch: compare with the last json()", () => {
  const s = store({ a: 0, rows: [{ n: 1 }] });
  let change: unknown, before = json(s);
  onUpdate(s, () => {
    const now = json(s);
    change = diff(before, now);
    before = now;
  });
  batch(s, () => (s.rows[0].n = 2));
  flush();
  expect(change).toEqual({ rows: { 0: { n: { __old: 1, __new: 2 } } } });
});
