import { afterEach, describe, expect, it } from "vitest";
import { json, store } from "../../../index";
import { batch, beginBatch, commitBatch } from "../../../batch";
import { resetBatchState } from "../../../core/batch-hook";
import { computed } from "../../../computed";
import { history } from "../../../history";

afterEach(resetBatchState);

const quiet = { skipInitialCall: true };

describe("setState inside a batch (#273)", () => {
  it.each([
    ["batch", (s: any, fn: () => void) => void batch(s, fn)],
    ["beginBatch", (s: any, fn: () => void) => {
      beginBatch(s);
      fn();
      commitBatch();
    }],
  ])("%s: tells each subscriber once, at the end", (_name, run) => {
    const s: any = store({ a: 0, b: 0 });
    const seen: any[] = [];
    s.subscribe((next: any, prev: any) => {
      seen.push(["whole", next.a, next.b, prev.a, prev.b]);
    }, quiet);
    s.subscribe(() => void seen.push(["key", s.a]), quiet);
    seen.length = 0;
    run(s, () => {
      s.b = 1;
      s.setState({ a: 1 });
      expect(s.a).toBe(1);
      expect(seen).toEqual([]);
      s.setState({ a: 2 });
    });
    expect(seen).toContainEqual(["whole", 2, 1, 0, 0]);
    expect(seen.filter(([kind]) => kind === "whole")).toHaveLength(1);
    expect(seen.filter(([kind]) => kind === "key")).toHaveLength(1);
    expect(json(s)).toEqual({ a: 2, b: 1 });
  });

  it("still leaves read-only computed keys alone and runs setters", () => {
    const s: any = store({ n: 1 });
    s.twice = computed(() => s.n * 2);
    batch(s, () => s.setState({ n: 2, twice: 99 }));
    expect(s.twice).toBe(4);
  });

  it("an unrelated store's batch does not hold it back", () => {
    const a: any = store({ x: 0 });
    const b: any = store({ y: 0 });
    const seen: number[] = [];
    b.subscribe((next: any) => void seen.push(next.y), quiet);
    batch(a, () => {
      b.setState({ y: 1 });
      expect(seen).toEqual([1]);
    });
    expect(seen).toEqual([1]);
  });
});

it.each([null, undefined])("setState(%s) does nothing", (value) => {
  const s: any = store({ a: 0 });
  let calls = 0;
  s.subscribe(() => void calls++, quiet);
  expect(() => s.setState(value)).not.toThrow();
  expect(calls).toBe(0);
  expect(json(s)).toEqual({ a: 0 });
});

describe("history.back() (#273)", () => {
  it("removes keys added since, and forward() brings them back", () => {
    const s: any = store({ a: 0 });
    const h = history(s);
    s.b = 1;
    s.c = { d: 2 };
    h.back();
    expect(json(s)).toEqual({ a: 0, b: 1 });
    h.back();
    expect(json(s)).toEqual({ a: 0 });
    expect("b" in s).toBe(false);
    h.travelTo(2);
    expect(json(s)).toEqual({ a: 0, b: 1, c: { d: 2 } });
    h.back();
    s.a = 5;
    expect(h.entries.map((e) => e.state)).toEqual([
      { a: 0 },
      { a: 0, b: 1 },
      { a: 5, b: 1 },
    ]);
  });

  it("keeps functions and computed keys, which are in no entry", () => {
    const save = () => {};
    const s: any = store({ a: 1 });
    const h = history(s);
    s.save = save;
    s.twice = computed(() => s.a * 2);
    s.a = 2;
    h.travelTo(0);
    expect(s.save).toBe(save);
    expect(s.twice).toBe(2);
  });

  it("a removed key is restored by back()", () => {
    const s: any = store({ a: 0, b: 1 });
    const h = history(s);
    delete s.b;
    h.back();
    expect(json(s)).toEqual({ a: 0, b: 1 });
    h.forward();
    expect(json(s)).toEqual({ a: 0 });
  });

  it("finishes when a subscriber throws, and shows no state in between", () => {
    const s: any = store({ items: [] });
    const h = history(s);
    batch(s, () => {
      s.selection = { name: "x" };
      s.selectedId = 1;
    });
    const seen: string[] = [];
    s.subscribe((state: any) => void seen.push(JSON.stringify(state)), quiet);
    s.subscribe(() => {
      if (s.selectedId == null) throw new Error("nothing selected");
    }, quiet);
    h.back();
    expect(json(s)).toEqual({ items: [] });
    expect(Object.keys(s)).toEqual(["items"]);
    expect(new Set(seen)).toEqual(new Set(['{"items":[]}']));
    h.forward();
    expect(json(s)).toEqual({ items: [], selection: { name: "x" }, selectedId: 1 });
  });

  it("removes a key named like an Object method, and one that holds a computed", () => {
    const s: any = store({ a: 1 });
    const h = history(s);
    s.toString = "x";
    s.stats = { n: 1 };
    s.stats.total = computed(() => s.a * 2);
    h.travelTo(0);
    expect(json(s)).toEqual({ a: 1 });
    expect(Object.keys(s)).toEqual(["a"]);
  });
});
