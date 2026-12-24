import { expect, it } from "vitest";
import { history } from "../../../history";
import { computed, json, store } from "../../..";

const make = () => {
  const other = store({ n: 1, total: computed(() => (other as any).n * 10) });
  const free = computed(() => (other as any).n * 100);
  return { s: store({ a: 1, b: 1, mine: computed(function (this: any) { return this.b * 2; }) }) as any, other: other as any, free };
};
// The state it is given cannot say which keys were read, so it hears of every change of its own store.
it.each([
  ["a computed value of another store", (o: any) => o.other.total, 10, 20],
  ["a key of another store", (o: any) => o.other.n, 1, 2],
  ["a computed value outside of a store", (o: any) => o.free(), 100, 200],
])("hears of its own store when it also reads %s", (_, read, one, two) => {
  const o = make(), seen: number[] = [];
  o.s.subscribe((st: any) => seen.push(st.a + read(o)));
  o.s.a = 2;
  o.other.n = 2;
  o.s.a = 3;
  expect(seen).toEqual([1 + one, 2 + one, 2 + two, 3 + two]);
});

it("json() has the keys in the order of now", () => {
  const s = store({ a: 1, b: 2 } as any);
  json(s);
  delete s.a;
  s.a = 1;
  expect(JSON.stringify(json(s))).toBe('{"b":2,"a":1}');
});

it("a subscriber that reads only another store still hears of every change of its own", () => {
  const s = store({ a: 0 }), other = store({ n: 0 });
  let runs = 0;
  s.subscribe(() => {
    runs++;
    if (other.n < 5) other.n = runs;
  });
  const before = runs;
  s.a = 1;
  expect(runs).toBeGreaterThan(before);
  const then = runs;
  s.a = 2;
  expect(runs).toBeGreaterThan(then);
});

it("a subscriber that ends an undo step hears of the next change", () => {
  const s = store({ a: 0 }), h = history(s, { throttleMs: 1000 });
  s.subscribe(() => h.flush());
  s.a = 1;
  s.a = 2;
  s.a = 3;
  expect(h.getEntries().map((e) => e.state.a)).toEqual([0, 1, 2, 3]);
  h.undo();
  expect(s.a).toBe(2);
});
