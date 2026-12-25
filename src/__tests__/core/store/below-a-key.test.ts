import { describe, expect, it } from "vitest";
import { store } from "../../..";
import { batch } from "../../../batch";

// A subscriber may take a list now and read it later, for example in a timer. So it hears of every write below a
// root key it read. See Slot in core/store/engine.ts: which objects are below it is found out when it is needed.
describe("a subscriber that only took a list", () => {
  const taken = (s: any, key = "rows") => {
    const seen = { runs: 0 };
    s.subscribe(() => {
      void s[key];
      seen.runs++;
    });
    seen.runs = 0;
    return seen;
  };

  it("hears of a write to a row, of a new row, and of a write to that", () => {
    const s: any = store({ rows: [{ n: 1, in: { v: 1 } }] }), seen = taken(s);
    s.rows[0].n = 2;
    s.rows[0].in.v = 2;
    s.rows.push({ n: 3 });
    s.rows[1].n = 4;
    expect(seen.runs).toBe(4);
  });

  it("hears of a row that is also somewhere else, and was read there first", () => {
    const row = { n: 1 }, s: any = store({ sel: row, rows: [{ row }] });
    void s.sel.n;
    const seen = taken(s);
    s.sel.n = 2;
    expect(seen.runs).toBe(1);
  });

  it("hears of such a row in a new list", () => {
    const s: any = store({ q: "", sel: { n: 1 }, rows: [] });
    void s.sel.n;
    const seen = taken(s);
    s.sel.n = 2; // not in the list yet
    expect(seen.runs).toBe(0);
    s.rows = [s.sel];
    s.sel.n = 3;
    expect(seen.runs).toBe(2);
    batch(s, () => void (s.rows = [{ a: s.sel }]));
    s.sel.n = 4;
    expect(seen.runs).toBe(4);
  });

  it("hears of a store that is deep inside, written by its own name", () => {
    const inner = store({ n: 1 }), s: any = store({ rows: [{ a: { inner } }] }), seen = taken(s);
    inner.n = 2;
    expect(seen.runs).toBe(1);
  });

  it("hears nothing of other keys, or of a list that a getter made from them", () => {
    const s: any = store({ q: { v: 1 }, rows: [{ n: 1 }], get open() { return (this as any).rows.filter((r: any) => r.n); } });
    const rows = taken(s), open = taken(s, "open");
    s.q.v = 2;
    expect([rows.runs, open.runs]).toEqual([0, 0]);
    s.rows[0].n = 3;
    expect([rows.runs, open.runs]).toEqual([1, 1]);
  });

  it("still hears after it stopped the only other one, in its first run", () => {
    const s: any = store({ rows: [{ n: 1 }] });
    let runs = 0;
    const stop = s.subscribe(() => void s.rows);
    s.subscribe(() => {
      void s.rows;
      stop();
      runs++;
    });
    s.rows[0].n = 2;
    s.rows[0].n = 3;
    expect(runs).toBe(3);
  });
});
