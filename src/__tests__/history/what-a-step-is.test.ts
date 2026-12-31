/** What one turn wrote is one step, also with undo() inside of it, with stores inside each other and with a second history. */
import { expect, it, vi } from "vitest";
import { computed, onUpdate, store, flush } from "../../index";
import { batch } from "../../batch";
import { history } from "../../history";

const turn = () => Promise.resolve();
const at = (h: any) => [h.canUndo, h.canRedo, h.currentIndex, h.length];

it("a write after undo() is a step of its own, in the same turn and in the same batch()", async () => {
  for (const inBatch of [false, true]) {
    const s = store({ n: 0 }), h = history(s);
    const both = () => {
      h.undo();
      s.n = 5;
    };
    s.n = 1;
    await turn();
    if (inBatch) batch(s, both);
    else both();
    await turn();
    expect([s.n, ...at(h)]).toEqual([5, true, false, 1, 1]);
    h.undo();
    flush();
    expect([s.n, ...at(h)]).toEqual([0, false, true, 0, 1]);
  }
});

it("length counts the steps that redo() can bring back too, and travelTo(length) goes to the last one", async () => {
  const s = store({ n: 0 }), h = history(s, { maxEntries: 3 });
  const seen: string[] = [];
  onUpdate(s, () => void seen.push(`${h.currentIndex} / ${h.length}`));
  for (const n of [1, 2, 3, 4]) {
    s.n = n;
    await turn();
  }
  flush();
  expect(seen).toEqual(["0 / 0", "1 / 1", "2 / 2", "3 / 3"]);
  h.travelTo(1);
  flush();
  expect([s.n, seen.at(-1)]).toEqual([2, "1 / 3"]);
  h.travelTo(h.length);
  flush();
  expect([s.n, seen.at(-1)]).toEqual([4, "3 / 3"]);
  h.undo();
  s.n = 9;
  flush();
  expect(seen.at(-1)).toBe("3 / 3"); // before the turn ends
  h.clear();
  flush();
  expect(at(h)).toEqual([false, false, 0, 0]);
});

it("undo() of one history is a step of another history of the same store", async () => {
  const s = store({ n: 0 }), one = history(s), two = history(s);
  s.n = 1;
  await turn();
  one.undo();
  await turn();
  expect([s.n, at(one), at(two)]).toEqual([0, [false, true, 0, 1], [true, false, 2, 2]]);
  two.undo();
  flush();
  expect(s.n).toBe(1);
});

it("a store inside, also two levels deep: its changes and its undo() are steps of the history around it", async () => {
  const deep = store({ z: 0 }), inner = store({ deep }), outer = store({ inner });
  const h = history(outer), own = history(deep);
  let shown: any;
  onUpdate(outer, () => (shown = at(h)));
  deep.z = 1;
  flush();
  expect(shown).toEqual([true, false, 1, 1]);
  await turn();
  own.undo();
  await turn();
  expect([deep.z, shown]).toEqual([0, [true, false, 2, 2]]);
  h.undo();
  flush();
  expect(deep.z).toBe(1);
  h.undo();
  flush();
  expect([deep.z, at(h)]).toEqual([0, [false, true, 0, 2]]);
});

it("undo() shows nobody a half-done state, also when a store inside is part of the step", async () => {
  const inner = store({ a: { x: 0 }, b: { x: 0 }, n: 0 }), outer = store({ inner, n: 0 }), h = history(outer);
  inner.a.x = 1;
  inner.b.x = 1;
  inner.n = 1;
  outer.n = 1;
  await turn();
  const inside: string[] = [], around: string[] = [];
  onUpdate(inner, () => void inside.push(`${inner.a.x}${inner.b.x}${inner.n}`));
  onUpdate(outer, () => void around.push(`${outer.inner.a.x}${outer.inner.b.x}${outer.inner.n}${outer.n}`));
  h.undo();
  h.redo();
  flush();
  expect([inside, around]).toEqual([["111", "000", "111"], ["1111", "0000", "1111"]]);
});

it("puts back the same object for what JSON does not know", async () => {
  class Money {
    constructor(public cents: number) {}
  }
  const pairs: [any, any][] = [
    [Symbol("a"), Symbol("a")],
    [new Error("a"), new Error("b")],
    [/a/, /b/],
    [new URL("https://a.test/"), new URL("https://b.test/")],
    [new Money(1), new Money(2)],
    [new Uint8Array([1]), new Uint8Array([2])],
    [new Map([[1, 1]]), new Map([[1, 1]])],
    [new Date(1), new Date(2)],
    [NaN, null],
    [undefined, null],
  ];
  for (const [before, after] of pairs) {
    const s = store({ v: before }), h = history(s);
    s.v = after;
    await turn();
    expect(at(h)).toEqual([true, false, 1, 1]);
    h.undo();
    flush();
    expect(Object.is(s.v, before)).toBe(true);
    h.redo();
    flush();
    expect(Object.is(s.v, after)).toBe(true);
  }
});

it("a function is no data: the newest one stays, and to write one is no step", async () => {
  const s: any = store({ first: "Ada", save: () => 1, get full() { return `${this.first} ${this.last}`; }, last: "Byron", run: [() => 1] });
  const h = history(s), keys = Object.keys(s), save = () => 2, close = () => 3;
  s.last = "Lovelace";
  await turn();
  s.save = save;
  s.close = close;
  s.initials = computed(() => s.first[0] + s.last[0]);
  await turn();
  expect(at(h)).toEqual([true, false, 1, 1]);
  h.undo();
  flush();
  expect([s.full, s.initials, s.save, s.close]).toEqual(["Ada Byron", "AB", save, close]);
  expect(Object.keys(s)).toEqual([...keys, "close", "initials"]);
  h.redo();
  flush();
  expect([s.full, s.initials, s.save, s.close]).toEqual(["Ada Lovelace", "AL", save, close]);
  s.last = () => 4; // data went away: that is a step
  s.run.push(() => 2);
  await turn();
  h.undo();
  flush();
  expect([s.last, s.run.length]).toEqual(["Lovelace", 1]);
});

it("those who read only the history, or a computed value of it, know within the write", async () => {
  const s: any = store({ rows: [{ t: "a", seen: { by: 0 } }], n: 0 }), h = history(s);
  const index = computed(() => h.currentIndex);
  let only: any, through: any;
  onUpdate(store({}), () => (only = at(h)));
  onUpdate(s, () => (through = [s.n, index()]));
  s.n = 1;
  flush();
  expect([only, through]).toEqual([[true, false, 1, 1], [1, 1]]);
  await turn();
  s.rows = s.rows.map((row: any) => ({ ...row, seen: { ...row.seen } })); // the same content: nothing to undo
  flush();
  expect(only).toEqual([true, false, 1, 1]);
  s.rows[0].seen = { by: 1 };
  flush();
  expect([only, index()]).toEqual([[true, false, 2, 2], 2]);
  await turn();
  h.undo();
  flush();
  expect([only, s.rows[0].seen.by]).toEqual([[true, true, 1, 2], 0]);
});

it("undo() draws a page once, and tells a subscriber once", async () => {
  const s = store({ a: 0, b: 0, list: [1] }), h = history(s), calls = vi.fn();
  s.a = 1;
  s.b = 1;
  s.list.push(2);
  await turn();
  onUpdate(s, () => calls(s.a, s.b, s.list.length, h.canUndo, h.canRedo));
  h.undo();
  h.redo();
  flush();
  expect(calls.mock.calls).toEqual([
    [1, 1, 2, true, false],
    [0, 0, 1, false, true],
    [1, 1, 2, true, false],
  ]);
});

it.each<[string, object, (s: any) => void]>([
  ['a write to the key ""', { groups: { "": 1 } }, (s) => (s.groups[""] = 2)],
  ['a new key ""', { groups: { a: 1 } }, (s) => (s.groups[""] = 1)],
  ["null instead of an invalid date", { due: new Date(NaN) }, (s) => (s.due = null)],
  ["an invalid date instead of Infinity", { due: Infinity }, (s) => (s.due = new Date(NaN))],
  ["a write beside a length that is NaN", { box: { length: NaN, width: 1 } }, (s) => (s.box.width = 2)],
  [
    "a write beside a length that is an equal object",
    { box: { length: { cm: 1 }, width: 1 } },
    (s) => {
      s.box.length = { cm: 1 };
      s.box.width = 2;
    },
  ],
  ["an object that looks like the list before it", { tags: ["a"] }, (s) => (s.tags = { 0: "a", length: 1 })],
])("%s is a step", async (_, start, write) => {
  const s = store(start), h = history(s);
  const before = structuredClone(start);
  write(s);
  await turn();
  expect(at(h)).toEqual([true, false, 1, 1]);
  h.undo();
  flush();
  expect(s).toEqual(before);
});

it("an invalid date that is set again is no step", async () => {
  const s = store({ due: new Date(NaN) }), h = history(s);
  s.due = new Date(NaN);
  await turn();
  expect(at(h)).toEqual([false, false, 0, 0]);
});

it("data that comes again, and is made the same as before in that turn, is no step", async () => {
  const load = () => [{ id: 2, tags: ["b"] }, { id: 1, tags: ["a"] }], tidy = () => s.rows.sort((a, b) => a.id - b.id).forEach((row) => row.tags.push("new"));
  const s = store({ rows: load(), user: { name: "Ann" } as { name: string; age?: number } });
  tidy();
  await turn();
  const h = history(s);
  for (let i = 0; i < 3; i++) {
    s.rows = load();
    tidy();
    s.user = { name: "Ann", age: 1 };
    delete s.user.age;
    await turn();
  }
  expect(at(h)).toEqual([false, false, 0, 0]);
  // But a row that was there before, in a new list, is
  s.rows[1].tags.push("more");
  s.rows = s.rows.filter(() => true);
  await turn();
  expect(at(h)).toEqual([true, false, 1, 1]);
  h.undo();
  expect(s.rows.map((row) => row.tags.join())).toEqual(["a,new", "b,new"]);
});
