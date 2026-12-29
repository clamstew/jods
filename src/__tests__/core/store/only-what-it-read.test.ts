import { describe, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../..";
import { batch } from "../../../batch";
import { history } from "../../../history";
import { flush } from "../../../index";

// 6.0: onUpdate() and subscribe() follow only what they read, as elements and computed() do.
// Until 5.x, one that took `s.rows` heard of every write below it.
const runs = (s: any, read: () => unknown) => {
  const seen = { runs: 0 };
  onUpdate(s, () => {
    read();
    seen.runs++;
  });
  seen.runs = 0;
  flush();
  return seen;
};

describe("a subscriber follows only what it read", () => {
  it("only took the list: hears of another list, and of nothing in it", () => {
    const s: any = store({ rows: [{ n: 1 }] }), seen = runs(s, () => s.rows);
    s.rows[0].n = 2;
    flush();
    s.rows.push({ n: 3 });
    flush();
    s.rows.reverse();
    flush();
    expect(seen.runs).toBe(0);
    s.rows = [];
    flush();
    expect(seen.runs).toBe(1);
  });

  it("read one row: hears of that row only", () => {
    const s: any = store({ rows: [{ n: 1 }, { n: 1 }] }), seen = runs(s, () => s.rows[0].n);
    s.rows[1].n = 2;
    flush();
    expect(seen.runs).toBe(0);
    s.rows[0].n = 2;
    flush();
    expect(seen.runs).toBe(1);
    s.rows.reverse(); // another object is at 0, with another number
    flush();
    expect(seen.runs).toBe(2);
    s.rows.push({ n: 3 }); // one run more than needed: a list counts as a whole
    flush();
    expect(seen.runs).toBe(3);
  });

  it("read the length", () => {
    const s: any = store({ rows: [{ n: 1 }] }), seen = runs(s, () => s.rows.length);
    s.rows[0].n = 2;
    flush();
    expect(seen.runs).toBe(0);
    s.rows.push({ n: 3 });
    flush();
    expect(seen.runs).toBe(1);
    s.rows.reverse(); // one run more than needed: a list counts as a whole
    flush();
    expect(seen.runs).toBe(2);
  });

  it("read the keys: a new value of a key is no new key", () => {
    const s: any = store({ map: { a: 1 } }), seen = runs(s, () => Object.keys(s.map));
    s.map.a = 2;
    flush();
    expect(seen.runs).toBe(0);
    s.map.b = 1;
    flush();
    expect(seen.runs).toBe(1);
  });

  it.each<[string, (s: any) => unknown]>([
    ["json(s.rows)", (s) => json(s.rows)],
    ["JSON.stringify(s.rows)", (s) => JSON.stringify(s.rows)],
    ["json(s)", (s) => json(s)],
    ["nothing", () => 0],
  ])("%s: hears of everything in it, also in a batch", (_, read) => {
    const s: any = store({ rows: [{ in: { v: 1 } }] }), seen = runs(s, () => read(s));
    s.rows[0].in.v = 2;
    flush();
    s.rows.push({ in: { v: 1 } });
    flush();
    s.rows[1].in.v = 2;
    flush();
    batch(s, () => (s.rows[1].in.v++, s.rows[0].in.v++));
    flush();
    expect(seen.runs).toBe(4);
  });

  it("adds one entry for one change, not two", () => {
    const s = store({ page: "home" }), log = store({ pages: [] as string[] });
    onUpdate(s, () => void log.pages.push(s.page));
    s.page = "cart";
    flush();
    expect(json(log).pages).toEqual(["home", "cart"]);
  });

  it("a callback that reads nothing, such as save(), hears of every write", () => {
    const s: any = store({ n: 0, rows: [{ v: 1 }] });
    const save = vi.fn();
    onUpdate(s, () => save());
    flush();
    save.mockClear();
    flush();
    s.n = 1;
    flush();
    s.rows[0].v = 2;
    flush();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("getState() hears of every write in the store", () => {
    const s: any = store({ rows: [{ n: 1 }] }), seen = runs(s, () => json(s));
    s.rows[0].n = 2;
    flush();
    s.rows.push({ n: 3 });
    flush();
    expect(seen.runs).toBe(2);
  });

  it("conditional reads follow the branch that ran", () => {
    const s = store({ show: false, secret: "a", other: 0 });
    let calls = 0;
    onUpdate(s, () => {
      calls++;
      if (s.show) void s.secret;
    });
    calls = 0;
    s.other = 1;
    flush();
    expect(calls).toBe(0);
    s.show = true;
    flush();
    expect(calls).toBe(1);
    s.secret = "b";
    flush();
    expect(calls).toBe(2);
    s.other = 2;
    flush();
    expect(calls).toBe(2);
  });

  it("a list of more than 10 items still follows the keys that were read", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ n: i }));
    const s: any = store({ rows }), seen = runs(s, () => s.rows[0].n + s.rows[11].n);
    s.rows[5].n = 50;
    flush();
    expect(seen.runs).toBe(0);
    s.rows[0].n = 10;
    flush();
    expect(seen.runs).toBe(1);
    s.rows[11].n = 111;
    flush();
    expect(seen.runs).toBe(2);
    const all = runs(s, () => s.rows.map((row: { n: number }) => row.n));
    s.rows[5].n = 51;
    flush();
    expect(all.runs).toBe(1);
  });

  it("batch() write-and-revert still runs once, because a field may have shown other text", () => {
    const s = store({ n: 0 });
    let calls = 0;
    onUpdate(s, () => {
      void s.n;
      calls++;
    });
    calls = 0;
    batch(s, () => {
      s.n = 1;
      s.n = 0;
    });
    flush();
    expect(calls).toBe(1);
    expect(s.n).toBe(0);
  });

  it("one click stays one undo step when a subscriber writes inside the callback", () => {
    const s = store({ rows: [{ done: false }], extra: 0 });
    const h = history(s);
    onUpdate(s, () => {
      if (h.canUndo && s.extra < 3) s.extra++;
    });
    s.rows[0].done = true;
    flush();
    expect([s.extra, h.currentIndex]).toEqual([2, 1]);
    h.undo();
    flush();
    expect([s.rows[0].done, s.extra]).toEqual([false, 0]);
  });
});

describe("silent changes from 5.x", () => {
  it("a captured list read later in a timer does not hear of a nested write", async () => {
    vi.useFakeTimers();
    const s: any = store({ rows: [{ n: 1 }] });
    let shown = 0, runs = 0;
    onUpdate(s, () => {
      const rows = s.rows;
      runs++;
      setTimeout(() => (shown = rows[0].n));
    });
    vi.runAllTimers();
    s.rows[0].n = 2;
    vi.runAllTimers();
    vi.useRealTimers();
    flush();
    expect([runs, shown]).toEqual([1, 1]);
  });

  it("computed() that returns a list without reading items does not hear of push()", () => {
    const s: any = store({ items: [1] });
    const list = computed(() => s.items);
    let calls = 0;
    onUpdate(s, () => (list(), calls++));
    calls = 0;
    s.items.push(2);
    flush();
    expect(calls).toBe(0);
    expect(list()).toEqual([1, 2]);
  });

  it("a shallow spread does not hear of a deeper nested write", () => {
    const s: any = store({ obj: { deep: { x: 1 } } }), seen = runs(s, () => ({ ...s.obj }));
    s.obj.deep.x = 2;
    flush();
    expect(seen.runs).toBe(0);
    s.obj.deep = { x: 3 };
    flush();
    expect(seen.runs).toBe(1);
  });

  it("Object.keys() hears of a new key, and not of a new value", () => {
    const s: any = store({ map: { a: 1 } }), seen = runs(s, () => Object.keys(s.map));
    s.map.a = 2;
    flush();
    expect(seen.runs).toBe(0);
    s.map.b = 1;
    flush();
    expect(seen.runs).toBe(1);
  });

  it("reading only a nested store does not hear of a write inside it", () => {
    const inner = store({ v: 1 });
    const outer: any = store({ inner });
    const taken = runs(outer, () => void outer.inner);
    inner.v = 2;
    flush();
    expect(taken.runs).toBe(0);
    const deep = runs(outer, () => outer.inner.v);
    inner.v = 3;
    flush();
    expect(deep.runs).toBe(1);
    const all = runs(outer, () => 0);
    inner.v = 4;
    flush();
    expect(all.runs).toBe(1);
  });
});
