import { describe, it, expect } from "vitest";
import { computed, json, store } from "../../index";

const rows = (n: number): any[] => Array.from({ length: n }, (_, id) => ({ id, tags: [id] }));
const row = (snap: any, id: number): any => Object.values(snap.items).find((r: any) => r.id === id);

/** Writes that leave rows in the state which jods has wrapped itself. */
const writes: [string, (s: any) => void][] = [
  ["filter", (s) => (s.items = s.items.filter((r: any) => r.id !== 1))],
  ["[...list, x]", (s) => (s.items = [...s.items, { id: 9 }])],
  ["two rows swapped", (s) => ([s.items[0], s.items[2]] = [s.items[2], s.items[0]])],
  ["an object of rows", (s) => (s.items = { a: s.items[0], b: s.items[2] })],
];

describe.each(writes)("json() after %s", (_, write) => {
  it("does not read the rows again while nothing changes", () => {
    let reads = 0;
    const items = rows(4);
    Object.defineProperty(items[0], "seen", { enumerable: true, get: () => ++reads });
    const s: any = store({ items });
    write(s);
    const first = json(s);
    reads = 0;
    expect(json(s)).toBe(first);
    expect(reads).toBe(0);
  });

  it("leaves the objects of computed values alone", () => {
    const values: any = {
      date: new Date(0),
      map: new Map([[1, 2]]),
      element: document.createElement("div"),
      plain: { map: new Map() },
    };
    const s: any = store({ items: rows(4) });
    for (const key in values) s[key] = computed(() => values[key]);
    write(s);
    for (const key in values) expect((json(s) as any)[key]).toBe(values[key]);
  });

  it("shows each change and keeps the other rows", () => {
    const s: any = store({ items: rows(4), n: 0 });
    const zero = s.items[0];
    write(s);
    const first: any = json(s);
    zero.tags.push(5);
    const next: any = json(s);
    expect(row(next, 0).tags).toEqual([0, 5]);
    expect(row(first, 0).tags).toEqual([0]);
    expect(row(next, 2)).toBe(row(first, 2));
    s.n++;
    expect((json(s) as any).items).toBe(next.items);
  });

  it("shows a computed value in a row that reads another store", () => {
    const other: any = store({ n: 1 });
    const s: any = store({ items: rows(4) });
    s.items[0].total = computed(() => other.n);
    s.items[2].total = computed(() => 7);
    write(s);
    const first = json(s);
    expect(row(first, 0).total).toBe(1);
    other.n = 2;
    const next = json(s);
    expect(row(next, 0).total).toBe(2);
    expect(row(next, 2)).toBe(row(first, 2));
  });
});

it("json() keeps the other rows when a row with a computed value changes", () => {
  const items = rows(5).map((r) => ({ ...r, twice: computed(() => r.id * 2) }));
  const s: any = store({ items });
  const first: any = json(s);
  s.items[0].tags.push(8);
  const next: any = json(s);
  expect(next.items[0]).toEqual({ id: 0, tags: [0, 8], twice: 0 });
  for (let i = 1; i < 5; i++) expect(next.items[i]).toBe(first.items[i]);
});

it("json() does not take one empty Map, or {}, for another", () => {
  const other: any = store({ value: 0 });
  const maps = [new Map(), new Map([[1, 1]])];
  const s: any = store({ o: { a: 1, m: computed(() => maps[other.value]) } });
  expect((json(s) as any).o.m).toBe(maps[0]);
  other.value = 1;
  expect((json(s) as any).o.m).toBe(maps[1]);
  s.o.m = {};
  expect((json(s) as any).o.m).toEqual({});
  expect((json(s) as any).o.m).not.toBeInstanceOf(Map);
});

it("json() of a part goes on telling its reader about that part", () => {
  const s: any = store({ items: rows(3) });
  s.items = s.items.filter((r: any) => r.id);
  json(s);
  const read = computed(() => JSON.stringify(json(s.items)));
  read();
  s.items[1].tags.push(7);
  expect(read()).toContain("[2,7]");
});
