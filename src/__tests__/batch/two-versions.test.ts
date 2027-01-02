import { describe, expect, it, vi } from "vitest";
import { computed, store, flush, onUpdate } from "../..";
import { batch, beginBatch, commitBatch } from "../../batch";
// A bundle of the published package
import * as published from "./fixtures/jods-4.5.0.mjs";

const now: any = { store, computed, onUpdate, batch, beginBatch, commitBatch };
const old: any = published;
const callBatch = (v: any, s: any, fn: () => void) => (v === old ? v.batch(s, fn) : v.batch(fn));
const callBegin = (v: any, s: any) => (v === old ? v.beginBatch(s) : v.beginBatch());

/** A store, and what a subscriber of it has seen. */
function watched(v: any, state: any) {
  const s = v.store(state);
  const seen: any[] = [];
  if (v.onUpdate) v.onUpdate(s, () => seen.push(s.n));
  else s.subscribe(() => seen.push(s.n));
  return { s, seen };
}

// Two copies of this version share what they need, see core/store/two-copies.test.ts.
describe("4.x and this version on one page", () => {
  it.each([
    ["this version", "4.5.0", now, old],
    ["4.5.0", "this version", old, now],
  ])("batch() of %s and a store of %s both go on working", (_b, _s, B, S) => {
    const { s, seen } = watched(S, { n: 0 });
    const mine = watched(B, { n: 0 });
    const fn = vi.fn();
    // 4.5 still checks the store. This version takes only the function.
    if (B === old) {
      expect(() => callBatch(B, s, fn)).toThrow("batch expects a jods store root");
      expect(() => callBegin(B, s)).toThrow("batch expects a jods store root");
      expect(fn).not.toHaveBeenCalled();
    }
    callBatch(S, s, () => void ((s.n = 1), (s.n = 2)));
    callBatch(B, mine.s, () => void ((mine.s.n = 1), (mine.s.n = 2)));
    flush();
    expect([seen, mine.seen]).toEqual([[0, 2], [0, 2]]);
  });

  it("a subscriber of one that reads the other hears only of its own", () => {
    const a = old.store({ n: 1 }), b: any = store({ n: 1 });
    const seen: number[] = [];
    onUpdate(b, () => void seen.push(a.n + b.n));
    a.n = 5;
    b.n = 2;
    flush();
    expect(seen).toEqual([2, 7]);
  });
});

describe.each([["this version", now, now]])("batch() with a store of %s", (_s, B, S) => {
  it("tells subscribers once, also after an earlier batch", () => {
    const { s, seen } = watched(S, { n: 0, list: [1] });
    for (const n of [2, 4]) {
      callBatch(B, s, () => {
        s.n = n - 1;
        s.n = n;
        s.list.push(n);
      });
    }
    s.n = 5;
    flush();
    expect(seen).toEqual([0, 2, 4, 5]);
    expect(s.list).toEqual([1, 2, 4]);
  });

  it("can write to a store of the other version", () => {
    const { s, seen } = watched(S, { n: 0 });
    const other = watched(B, { n: 0 });
    callBatch(B, other.s, () => {
      s.n = 1;
      other.s.n = 1;
    });
    expect(seen.at(-1)).toBe(1);
    expect(other.seen).toEqual([0, 1]);
  });

  it("nests in a batch() of the other version", () => {
    const { s, seen } = watched(S, { n: 0 });
    callBatch(S, s, () => {
      s.n = 1;
      callBatch(B, s, () => void (s.n = 2));
      s.n = 3;
    });
    callBatch(B, s, () => {
      s.n = 4;
      callBatch(S, s, () => void (s.n = 5));
      s.n = 6;
    });
    s.n = 7;
    flush();
    expect(seen).toEqual([0, 3, 6, 7]);
  });

  it("beginBatch() and commitBatch(), also when the other version commits", () => {
    const { s, seen } = watched(S, { n: 0 });
    callBegin(B, s);
    s.n = 1;
    s.n = 2;
    B.commitBatch();
    callBegin(B, s);
    s.n = 3;
    s.n = 4;
    S.commitBatch();
    s.n = 5;
    flush();
    expect(seen).toEqual([0, 2, 4, 5]);
  });

  it("runs the setter of a computed", () => {
    const double = S.computed(function (this: any) {
      return this.n * 2;
    });
    double.set = function (this: any, v: number) {
      this.n = v / 2;
    };
    const s = S.store({ n: 1, double });
    const seen: any[] = [];
    onUpdate(s, () => seen.push(s.double));
    callBatch(B, s, () => {
      s.double = 6;
      s.double = 8;
    });
    s.n = 5;
    flush();
    expect(seen).toEqual([2, 8, 10]);
  });

  it("an error in it leaves the store working", () => {
    const { s, seen } = watched(S, { n: 0 });
    const fail = () =>
      callBatch(B, s, () => {
        s.n = 1;
        callBegin(B, s);
        s.n = 2;
        throw new Error("mine");
      });
    expect(fail).toThrow("mine");
    s.n = 3;
    flush();
    expect(seen).toEqual([0, 2, 3]);
  });
});
