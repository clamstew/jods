import { describe, expect, it } from "vitest";
import { batch } from "../../batch";
import { computed, json, store, flush, onUpdate } from "../../index";
import { watch, type Watcher } from "../../core/store/engine";

const rows = (n: number) => Array.from({ length: n }, (_, id) => ({ id, sub: { text: "row " + id } }));

describe("json(store) while somebody listens", () => {
  it("notes the store, not each value in it", () => {
    const s = store({ count: 0, rows: rows(1000) });
    const w = { l: [], f() {} } as unknown as Watcher;
    watch(w, () => json(s));
    expect(w.l.length).toBeLessThan(30); // three for each note, and it was one for each value
  });

  it("does not look at the rows again when only another key changed", () => {
    const s = store({ count: 0, rows: rows(3) });
    let last: any;
    onUpdate(s, () => void (last = json(s)));
    const before = last;
    s.count++;
    flush();
    expect(last).toEqual({ count: 1, rows: rows(3) });
    expect(last.rows).toBe(before.rows);
  });

  it("hears of a change deep inside, also of a row that came later", () => {
    const s = store({ rows: rows(2) });
    let text = "";
    onUpdate(s, () => void (text = json(s).rows.map((r) => r.sub.text).join()));
    s.rows[1].sub.text = "a";
    flush();
    expect(text).toBe("row 0,a");
    s.rows.push({ id: 9, sub: { text: "new" } });
    s.rows[2].sub.text = "b";
    flush();
    expect(text).toBe("row 0,a,b");
  });

  it("hears of what computed values and getters read in another store", () => {
    const other = store({ price: 1, tax: 1 });
    const s = store({
      n: 1,
      total: computed(() => other.price * 2),
      get tax() {
        return other.tax;
      },
    });
    let seen: any;
    onUpdate(s, () => void (seen = json(s)));
    other.price = 5;
    flush();
    expect(seen).toEqual({ n: 1, total: 10, tax: 1 });
    other.tax = 7;
    flush();
    expect(seen).toEqual({ n: 1, total: 10, tax: 7 });
  });

  it("hears of a store inside the store", () => {
    const inner = store({ list: rows(1) });
    const s = store({ inner });
    let seen: any;
    onUpdate(s, () => void (seen = json(s)));
    inner.list[0].sub.text = "x";
    flush();
    expect(seen).toEqual({ inner: { list: [{ id: 0, sub: { text: "x" } }] } });
  });

  it("a computed value with json() is right after a part was copied alone, and in a batch", () => {
    const s = store({ n: 0, rows: rows(2) });
    const text = computed(() => JSON.stringify(json(s)));
    const now = () => JSON.stringify({ n: s.n, rows: s.rows.map((r) => ({ id: r.id, sub: { text: r.sub.text } })) });
    text();
    s.rows[0].sub.text = "a";
    json(s.rows[0]); // this makes a new copy of the row. The copy of the list is old, all the same
    expect(text()).toBe(now());
    batch(s, () => {
      s.rows[1].sub.text = "b";
      expect(text()).toBe(now());
      s.n = 5;
    });
    expect(text()).toBe(now());
  });
});
