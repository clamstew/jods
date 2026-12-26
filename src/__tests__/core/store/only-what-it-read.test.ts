import { describe, expect, it } from "vitest";
import { json, onUpdate, store } from "../../..";
import { batch } from "../../../batch";

// 6.0: onUpdate() and subscribe() follow only what they read, as elements and computed() do.
// Until 5.x, one that took `s.rows` heard of every write below it.
const runs = (s: any, read: () => unknown) => {
  const seen = { runs: 0 };
  onUpdate(s, () => {
    read();
    seen.runs++;
  });
  seen.runs = 0;
  return seen;
};

describe("a subscriber follows only what it read", () => {
  it("only took the list: hears of another list, and of nothing in it", () => {
    const s: any = store({ rows: [{ n: 1 }] }), seen = runs(s, () => s.rows);
    s.rows[0].n = 2;
    s.rows.push({ n: 3 });
    s.rows.reverse();
    expect(seen.runs).toBe(0);
    s.rows = [];
    expect(seen.runs).toBe(1);
  });

  it("read one row: hears of that row only", () => {
    const s: any = store({ rows: [{ n: 1 }, { n: 1 }] }), seen = runs(s, () => s.rows[0].n);
    s.rows[1].n = 2;
    s.rows.push({ n: 3 });
    expect(seen.runs).toBe(0);
    s.rows[0].n = 2;
    expect(seen.runs).toBe(1);
    s.rows.reverse(); // another object is at 0, with another number
    expect(seen.runs).toBe(2);
  });

  it("read the length", () => {
    const s: any = store({ rows: [{ n: 1 }] }), seen = runs(s, () => s.rows.length);
    s.rows[0].n = 2;
    s.rows.reverse();
    expect(seen.runs).toBe(0);
    s.rows.push({ n: 3 });
    expect(seen.runs).toBe(1);
  });

  it("read the keys: a new value of a key is no new key", () => {
    const s: any = store({ map: { a: 1 } }), seen = runs(s, () => Object.keys(s.map));
    s.map.a = 2;
    expect(seen.runs).toBe(0);
    s.map.b = 1;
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
    s.rows.push({ in: { v: 1 } });
    s.rows[1].in.v = 2;
    batch(s, () => (s.rows[1].in.v++, s.rows[0].in.v++));
    expect(seen.runs).toBe(4);
  });

  it("adds one entry for one change, not two", () => {
    const s = store({ page: "home" }), log = store({ pages: [] as string[] });
    onUpdate(s, () => void log.pages.push(s.page));
    s.page = "cart";
    expect(json(log).pages).toEqual(["home", "cart"]);
  });
});
