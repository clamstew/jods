import { describe, expect, it } from "vitest";
import { computed, flush, json, onUpdate, store } from "../../index";
import { watch } from "../../core/store/engine";
import { history } from "../../history";

describe("sort() gives the rows as they are everywhere else", () => {
  it("a computed value of a row is its result", () => {
    const s = store({ rows: [] as any[] });
    for (const n of [3, 1, 2]) s.rows.push({ n, score: computed(() => n * 2) });
    s.rows.sort((a, b) => a.score - b.score);
    expect(s.rows.map((row) => row.n)).toEqual([1, 2, 3]);
  });

  it("=== and a Map find them", () => {
    const s = store({ pinned: null as any, rows: [{ n: 1 }, { n: 2 }, { n: 3 }] });
    s.pinned = s.rows[2];
    s.rows.sort((a, b) => Number(b === s.pinned) - Number(a === s.pinned));
    expect(s.rows.map((row) => row.n)).toEqual([3, 1, 2]);

    const place = new Map(s.rows.map((row) => [row, row.n]));
    s.rows.sort((a, b) => place.get(a)! - place.get(b)!);
    expect(s.rows.map((row) => row.n)).toEqual([1, 2, 3]);
  });

  it("without a function, and with a wrong one, as in a plain list", () => {
    const s = store({ list: [3, 1, 2] });
    expect(s.list.sort()).toBe(s.list);
    expect([...s.list]).toEqual([1, 2, 3]);
    expect(() => s.list.sort(null as any)).toThrow(TypeError);
  });
});

describe("a list with empty places has them again after undo()", () => {
  it("the cells of a board", () => {
    const s = store({ cells: new Array(3) as string[] });
    const steps = history(s);
    s.cells[1] = "x";
    flush();
    steps.undo();
    expect(0 in s.cells).toBe(false);
    expect(s.cells.length).toBe(3);
    steps.redo();
    expect(0 in s.cells).toBe(false);
    expect(s.cells[1]).toBe("x");
  });

  it("nothing was written: no step", () => {
    const s = store({ cells: new Array(3) as string[] });
    const steps = history(s);
    s.cells.push();
    flush();
    expect(steps.length).toBe(0);
  });
});

describe("indexOf() and includes()", () => {
  it("find a row in each of its forms, and what a computed value in the list gives", () => {
    const a = store({ rows: [{ n: 1 }, { n: 2 }] });
    const s = store({ list: [] as any[] });
    s.list = [a.rows[1], , a, NaN, computed(() => 7), a.rows[1]];
    expect(s.list.indexOf(a.rows[1])).toBe(0);
    expect(s.list.indexOf(s.list[0])).toBe(0);
    expect(s.list.lastIndexOf(a.rows[1])).toBe(5);
    expect(s.list.indexOf(a.rows[1], 1)).toBe(5);
    expect(s.list.includes(a)).toBe(true);
    expect(s.list.includes(NaN)).toBe(true);
    expect(s.list.includes(undefined)).toBe(true);
    expect(s.list.indexOf(undefined)).toBe(-1);
    expect(s.list.includes(7)).toBe(true);
    expect(s.list.includes({ n: 2 })).toBe(false);
    s.list = [computed(() => a.rows[1])];
    expect(s.list.indexOf(a.rows[1])).toBe(0);
  });

  it("who asks hears of the list", () => {
    const s = store({ ids: [1] });
    let has;
    onUpdate(s, () => void (has = s.ids.includes(2)));
    s.ids.push(2);
    flush();
    expect(has).toBe(true);
  });
});

it("two loops, one in the other, do not note the same keys again and again", () => {
  const s = store({ rows: Array.from({ length: 300 }, (_, i) => ({ from: i, to: i + 1 })), n: 0 });
  const reader: any = { l: [], f() {} };
  let n = 0;
  watch(reader, () => {
    for (const a of s.rows) for (const b of s.rows) if (a.from < b.to && b.from < a.to) n++;
  });
  expect(n).toBe(300);
  expect(reader.l.length).toBeLessThan(50_000); // it was 1,000,000
  const noted = new Set<string>();
  for (let i = 0; i < reader.l.length; i += 3) if (/from|to/.test(String(reader.l[i + 1]))) noted.add(reader.l[i].o.from + reader.l[i + 1]);
  expect(noted.size).toBe(600);
});

it("a chain of computed values that fills the stack: an error, and the right value later", () => {
  const s = store({ rows: [] as any[] });
  for (let i = 0; i < 20_000; i++) {
    const before = s.rows[i - 1];
    s.rows.push({ amount: 1 });
    const row = s.rows[i];
    row.balance = computed(() => (before ? before.balance : 0) + row.amount);
  }
  const all = () => s.rows.forEach((row) => row.balance);
  const last = s.rows[19_999];
  all(); // one after the other, so each asks only the one before
  expect(last.balance).toBe(20_000);
  s.rows[0].amount = 5;
  expect(() => last.balance).toThrow(RangeError);
  s.rows[0].amount = 2;
  all();
  expect(last.balance).toBe(20_001); // it stayed 20,000
});

describe("json() with a computed value that gives rows of the store", () => {
  const start = () => {
    const s: any = store({
      first: computed(() => s.rows[0]),
      open: computed(() => s.rows.filter((row: any) => !row.done)),
      rows: [{ text: "a", done: false }],
      picked: null,
      n: 0,
    });
    return s;
  };

  it("the copy does not change with the store", () => {
    const s = start();
    const one = json(s);
    s.n++; // `rows` did not change, so its last copy is taken again
    const two = json(s);
    s.rows[0].text = "b";
    for (const copy of [one, two]) expect([copy.rows[0].text, copy.first.text, copy.open[0].text]).toEqual(["a", "a", "a"]);
    expect(two.first).toBe(two.rows[0]);
  });

  it("who freezes the copy, as Immer does, does not freeze the store", () => {
    const s = start();
    Object.freeze(json(s).first);
    s.rows[0].text = "b";
    expect(s.rows[0].text).toBe("b");
  });

  it("after json() a row can still be in two places", () => {
    const s = start();
    json(s);
    s.picked = s.rows[0];
    s.picked.text = "b";
    expect(s.rows[0].text).toBe("b");
  });
});
