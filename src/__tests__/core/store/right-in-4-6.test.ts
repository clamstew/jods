import { describe, expect, it, vi } from "vitest";
import { computed, diff, store } from "../../../index";
import { batch, beginBatch, commitBatch } from "../../../batch";
import { JodsElement } from "../../../element";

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
  s.subscribe(fn);
  fn.mockClear();
  write(s);
  return fn.mock.calls.length;
};

describe("code that is right in 4.6: a subscriber hears of everything below a key that it read", () => {
  it.each<[string, (s: S) => unknown]>([
    ["only the list", (s) => s.items],
    ["one row", (s) => s.items[0]],
    ["a text of one row", (s) => s.items[0].t],
    ["the length", (s) => s.items.length],
  ])("reads %s", (_, read) => {
    expect(runs(read, (s) => (s.items[0].t += "!"))).toBe(1);
    expect(runs(read, (s) => (s.items[1].t += "!"))).toBe(1);
    expect(runs(read, (s) => s.items[1].o.v++)).toBe(1);
    expect(runs(read, (s) => s.items.push({ t: "c", o: { v: 1 } }))).toBe(1);
    expect(runs(read, (s) => (s.user.name += "!"))).toBe(0);
    expect(runs(read, (s) => s.n++)).toBe(0);
  });

  it("reads one row now and another one later, in a timer", async () => {
    vi.useFakeTimers();
    const s = make();
    let shown = "";
    s.subscribe(() => {
      const list = s.items;
      const first = list[0].t;
      setTimeout(() => (shown = first + list[1].t));
    });
    vi.runAllTimers();
    s.items[1].t = "new";
    vi.runAllTimers();
    vi.useRealTimers();
    expect(shown).toBe("anew");
  });

  it("hears of objects that came later, and of ones it was given from outside", () => {
    const s = make();
    let count = 0;
    s.subscribe(() => (s.items, count++));
    const row = { t: "c", o: { v: 1 } } as any;
    s.items.push(row);
    s.items[2].o.v = 2;
    s.items = [...s.items, { t: "d", o: { v: 1 } }];
    s.items[3].o.v = 2;
    row.extra = { v: 1 }; // behind the back of the store
    (s.items[2] as any).extra.v = 2;
    expect(count).toBe(6);
  });

  it("hears of a store inside", () => {
    expect(runs((s) => s.inner, (s) => s.inner.z++)).toBe(1);
    expect(runs((s) => s.inner, (s) => s.inner.q[0].v++)).toBe(1);
    expect(runs((s) => s.ui, (s) => s.ui.inner.z++)).toBe(1);
    expect(runs(() => 0, (s) => s.ui.inner.z++)).toBe(1);
  });

  it("a computed value that gives the list hears of push() and sort(), so do its readers", () => {
    const s = make();
    const list = computed(() => s.items);
    let count = 0;
    s.subscribe(() => (list(), count++));
    s.items.push({ t: "c", o: { v: 1 } });
    s.items.sort((a, b) => (a.t < b.t ? 1 : -1));
    expect(count).toBe(3);
  });

  it("an element with `store` too", async () => {
    const s = make();
    let count = 0;
    class E extends JodsElement {
      store = s;
      render() {
        count++;
        void s.items;
      }
    }
    E.define("right-in-46");
    const e = document.createElement("right-in-46");
    document.body.append(e);
    s.items[1].o.v++;
    await Promise.resolve();
    expect(count).toBe(2);
    e.remove();
  });
});

describe("code that is right in 4.6: a subscriber that writes", () => {
  it("runs once more when it changes what it read, not again and again", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = store({ runs: 0, x: 0 });
    s.subscribe(() => (s.runs = s.runs + 1));
    expect(s.runs).toBe(1);
    s.x = 1; // not read
    expect(s.runs).toBe(1);
    expect(warn).not.toHaveBeenCalled();
    s.runs = 100;
    expect(s.runs).toBe(102);
    s.runs = 200;
    expect(s.runs).toBe(202);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("two that change what the other one read come to an end", () => {
    const s = store({ a: 0, b: 0 });
    let first = 0, second = 0;
    s.subscribe(() => (first++, (s.b = s.a + 1)));
    s.subscribe(() => (second++, (s.a = s.b + 1)));
    s.a = 100;
    expect([first, second, s.a, s.b]).toEqual([4, 3, 104, 103]);
  });

  it("reads right after its write what another one made of it", () => {
    const s = store({ a: 0 });
    const other = store({ v: 0, double: 0 });
    const seen: number[] = [];
    other.subscribe(() => (other.double = other.v * 2));
    s.subscribe(() => {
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
    a.subscribe(() => void seen.push(a.x));
    b.subscribe(() => (b.double = b.y * 2));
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
    a.subscribe(() => void log.push("a" + a.x));
    b.subscribe(() => void log.push("b" + b.y));
    beginBatch(a);
    beginBatch(b);
    a.x = b.y = 1;
    commitBatch();
    log.push("-");
    commitBatch();
    expect(log).toEqual(["a0", "b0", "b1", "-", "a1"]);
  });
});

describe("code that is right in 4.6: `previous`", () => {
  it("has what others wrote since, also when this subscriber did not run", () => {
    const s = store({ a: 0, b: 0 });
    const seen: unknown[] = [];
    s.subscribe((_now, before) => {
      void s.a;
      seen.push({ ...before });
    });
    s.b = 1;
    s.a = 1;
    expect(seen).toEqual([{ a: 0, b: 0 }, { a: 0, b: 1 }]);
  });
});

it("code that is right in 4.6: diff(previous, state) shows a nested change in a batch", () => {
  const s = store({ a: 0, rows: [{ n: 1 }] });
  let change: unknown;
  s.subscribe((now, before) => (change = diff(before!, now)), { skipInitialCall: true });
  batch(s, () => (s.rows[0].n = 2));
  expect(change).toEqual({ rows: { 0: { n: { __old: 1, __new: 2 } } } });
});
