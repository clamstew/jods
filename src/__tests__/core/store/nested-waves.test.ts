import { afterEach, describe, expect, it } from "vitest";
import { json, store } from "../../../index";
import { batch, beginBatch, commitBatch } from "../../../batch";
import { resetBatchState } from "../../../core/batch-hook";
import { history } from "../../../history";
import { computed } from "../../../computed";

afterEach(resetBatchState);

// What other subscribers are given when one of them writes.

type Bag = Record<string, any>;
const quiet = { skipInitialCall: true };

/** Runs `change` on a store where setting `a` makes a subscriber set `b`. */
function told(first: "looker" | "writer", change: (s: any) => void) {
  const s: any = store<Bag>({ a: 0, b: 0 });
  const seen: any[] = [];
  const look = () =>
    s.subscribe((st: any, pv: any) => void seen.push([{ ...st }, { ...pv }]), quiet);
  if (first === "looker") look();
  s.subscribe(() => {
    if (s.a === 1 && s.b === 0) s.b = 1;
  });
  if (first === "writer") look();
  change(s);
  return seen;
}

const changes: [string, (s: any) => void][] = [
  ["a plain write", (s) => (s.a = 1)],
  ["setState()", (s) => s.setState({ a: 1 })],
  ["batch()", (s) => batch(s, () => (s.a = 1))],
];

describe.each(changes)("a subscriber that writes during %s", (_name, change) => {
  it("does not hide the first change from later subscribers", () => {
    expect(told("writer", change)).toEqual([
      [
        { a: 1, b: 1 },
        { a: 0, b: 0 },
      ],
    ]);
  });

  it("never shows a state that did not exist, and ends on the newest", () => {
    const seen = told("looker", change);
    for (const [state] of seen) expect(state.a).toBe(1);
    expect(seen.at(-1)[0]).toEqual({ a: 1, b: 1 });
    expect(seen[0][1]).toEqual({ a: 0, b: 0 });
  });
});

it("undo is not reverted by a subscriber that writes", () => {
  const s = store({ page: 1, loading: false });
  const h = history(s);
  s.page = 2;
  const seen: string[] = [];
  s.subscribe((state) => void seen.push(JSON.stringify(state)), quiet);
  s.subscribe((state) => {
    if (state.page === 1 && !state.loading) s.loading = true;
  }, quiet);
  h.back();
  expect(seen).toEqual([
    '{"page":1,"loading":false}',
    '{"page":1,"loading":true}',
  ]);
});

it("another store's subscriber that writes back builds on the new state", () => {
  const s: any = store({ a: 0, b: 0 });
  const other = store({ n: 0 });
  const states: any[] = [];
  s.subscribe((st: any) => void states.push({ ...st }), quiet);
  other.subscribe(() => {
    if (s.a === 1) s.b = 1;
  });
  s.a = 1;
  expect(states.filter((st) => st.a !== 1)).toEqual([]);
  expect(states.at(-1)).toEqual({ a: 1, b: 1 });
});

it("computed keys in `previous` keep their old values", () => {
  const s: any = store<Bag>({ a: 1, b: 0 });
  s.twice = computed(() => s.a * 2);
  s.subscribe(() => {
    if (s.a === 5 && s.b === 0) s.b = 1;
  });
  const seen: any[] = [];
  s.subscribe((st: any, pv: any) => void seen.push([st.twice, pv.twice, st.b, pv.b]), quiet);
  s.a = 5;
  expect(seen).toEqual([[10, 2, 1, 0]]);
});

it("a write made while a batch with an open beginBatch() is delivered arrives", () => {
  const s: any = store({ a: 0, b: 0 });
  const seen: number[] = [];
  s.subscribe(() => {
    if (s.a === 1 && s.b === 0) s.b = 5;
  });
  s.subscribe(() => void seen.push(s.b));
  batch(s, () => {
    beginBatch(s);
    s.a = 1;
  });
  commitBatch();
  expect(seen.at(-1)).toBe(5);
});

it.each([
  ["getState()", (s: any) => s.getState().b],
  ["json()", (s: any) => (json(s) as any).b],
])("a subscriber that reads everything with %s still does after it threw", (_n, read) => {
  const s: any = store({ a: 0, b: 0 });
  let boom = false;
  const seen: number[] = [];
  s.subscribe(() => {
    void s.a;
    if (boom) {
      boom = false;
      throw new Error("once");
    }
    seen.push(read(s));
  });
  boom = true;
  expect(() => (s.a = 1)).toThrow("once");
  s.b = 5;
  expect(seen.at(-1)).toBe(5);
});
