import { afterEach, describe, expect, it } from "vitest";
import { json, store, flush } from "../../../index";
import { batch, beginBatch, commitBatch } from "../../../batch";
import { resetBatchState, printed } from "../../../test/engineTestUtils";
import { computed } from "../../../computed";
import { history } from "../../../history";
import { assign, subscribe, storeOf } from "../../../core/store/engine";
import { follow } from "../../helpers/follow";

afterEach(resetBatchState);

const quiet = { skipInitialCall: true };

describe("assign inside a batch (#273)", () => {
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
    follow(s, (next: any, prev: any) => {
      seen.push(["whole", next.a, next.b, prev.a, prev.b]);
    }, quiet);
    subscribe(storeOf(s), () => void seen.push(["key", s.a]), true);
    seen.length = 0;
    run(s, () => {
      s.b = 1;
      assign(s, { a: 1 });
      expect(s.a).toBe(1);
      expect(seen).toEqual([]);
      assign(s, { a: 2 });
    });
    expect(seen).toContainEqual(["whole", 2, 1, 0, 0]);
    expect(seen.filter(([kind]) => kind === "whole")).toHaveLength(1);
    expect(seen.filter(([kind]) => kind === "key")).toHaveLength(1);
    expect(json(s)).toEqual({ a: 2, b: 1 });
  });

  it("still leaves read-only computed keys alone and runs setters", () => {
    const s: any = store({ n: 1 });
    s.twice = computed(() => s.n * 2);
    batch(s, () => assign(s, { n: 2, twice: 99 }));
    expect(s.twice).toBe(4);
  });

  it("an unrelated store's batch does not hold it back", () => {
    const a: any = store({ x: 0 });
    const b: any = store({ y: 0 });
    const seen: number[] = [];
    follow(b, (next: any) => void seen.push(next.y), quiet);
    batch(a, () => {
      assign(b, { y: 1 });
      flush();
      expect(seen).toEqual([1]);
    });
    flush();
    expect(seen).toEqual([1]);
  });
});

describe("history.undo() (#273)", () => {
  it("removes keys added since, and redo() brings them back", () => {
    const s: any = store({ a: 0 });
    const h = history(s);
    s.b = 1;
    h.flush();
    s.c = { d: 2 };
    h.undo();
    flush();
    expect(json(s)).toEqual({ a: 0, b: 1 });
    h.undo();
    flush();
    expect(json(s)).toEqual({ a: 0 });
    expect("b" in s).toBe(false);
    h.travelTo(2);
    flush();
    expect(json(s)).toEqual({ a: 0, b: 1, c: { d: 2 } });
    h.undo();
    s.a = 5;
    flush();
    expect(json(s)).toEqual({ a: 5, b: 1 });
    h.undo();
    flush();
    expect(json(s)).toEqual({ a: 0, b: 1 });
  });

  it("keeps functions and computed keys, which are in no entry", () => {
    const save = () => {};
    const s: any = store({ a: 1 });
    const h = history(s);
    s.save = save;
    s.twice = computed(() => s.a * 2);
    s.a = 2;
    h.travelTo(0);
    flush();
    expect(s.save).toBe(save);
    expect(s.twice).toBe(2);
  });

  it("a removed key is restored by undo()", () => {
    const s: any = store({ a: 0, b: 1 });
    const h = history(s);
    delete s.b;
    h.undo();
    flush();
    expect(json(s)).toEqual({ a: 0, b: 1 });
    h.redo();
    flush();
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
    follow(s, (state: any) => void seen.push(JSON.stringify(state)), quiet);
    subscribe(storeOf(s), () => {
      if (s.selectedId == null) throw new Error("nothing selected");
    }, true);
    expect(printed(() => h.undo())).toContain("nothing selected");
    expect(json(s)).toEqual({ items: [] });
    expect(Object.keys(s)).toEqual(["items"]);
    expect(new Set(seen)).toEqual(new Set(['{"items":[]}']));
    h.redo();
    expect(json(s)).toEqual({ items: [], selection: { name: "x" }, selectedId: 1 });
  });

  it("removes a key named like an Object method, and one that holds a computed", () => {
    const s: any = store({ a: 1 });
    const h = history(s);
    s.toString = "x";
    s.stats = { n: 1 };
    s.stats.total = computed(() => s.a * 2);
    h.travelTo(0);
    flush();
    expect(json(s)).toEqual({ a: 1 });
    expect(Object.keys(s)).toEqual(["a"]);
  });
});
