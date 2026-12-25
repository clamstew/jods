import { expect, it, vi } from "vitest";
import { computed, diff, json, onUpdate, store } from "../../../index";
import { batch } from "../../../batch";
import { history } from "../../../history";
import { persist } from "../../../persist/local";
import { persist as persistAny } from "../../../persist";
import { assign } from "../../../core/store/engine";
import { patch } from "../../../sync";

const make = () => store({
  get full() {
    return `${this.first} ${this.last}`;
  },
  first: "Ann",
  last: "Lee",
  edits: 0,
  get loud() {
    return this.first.toUpperCase();
  },
  set loud(to: string) {
    this.first = to[0] + to.slice(1).toLowerCase();
    this.edits++;
  },
  get odd() {
    return this.list.filter((n) => n % 2);
  },
  list: [1, 2, 3],
});
const data = { first: "Ann", last: "Lee", edits: 0, list: [1, 2, 3] };

it("a getter in a store follows what it reads, and only its readers run", () => {
  const s = make(), seen: string[] = [];
  onUpdate(s, () => void seen.push(s.full));
  s.first = "Bo";
  s.edits = 5;
  expect(seen).toEqual(["Ann Lee", "Bo Lee"]);
  s.list.push(5);
  expect(s.odd).toEqual([1, 3, 5]);
});

it("its `set` is called, and without one it is read-only", () => {
  const s = make();
  s.loud = "BO";
  expect([s.first, s.loud, s.edits]).toEqual(["Bo", "BO", 1]);
  expect(() => ((s as any).full = "x")).toThrow(TypeError);
  expect(s.full).toBe("Bo Lee");
});

it("a getter can read a computed value, and the other way round", () => {
  const s: any = store({
    a: 1,
    twice: computed(() => s.a * 2),
    get four() {
      return this.twice * 2;
    },
    eight: computed(() => s.four * 2),
  });
  s.a = 3;
  expect([s.four, s.eight]).toEqual([12, 24]);
  expect(json(s)).toEqual({ a: 3, twice: 6, four: 12, eight: 24 });
});

it("json() has its value. JSON.stringify() leaves it out, so what is saved can be put back", () => {
  const s = make();
  expect(json(s)).toEqual({ ...data, full: "Ann Lee", loud: "ANN", odd: [1, 3] });
  expect(JSON.parse(JSON.stringify(s))).toEqual(data);
  Object.assign(s, { ...JSON.parse(JSON.stringify(s)), last: "Ray" });
  expect([s.full, s.edits]).toEqual(["Ann Ray", 0]);
});

it("undo() leaves it alone, also when it comes before its data", () => {
  const s = make(), h = history(s);
  s.first = "Bo";
  batch(s, () => {
    s.last = "Ray";
    s.list.push(5);
  });
  h.undo();
  expect(json(s)).toEqual({ ...data, first: "Bo", full: "Bo Lee", loud: "BO", odd: [1, 3] });
  h.undo();
  expect(json(s)).toEqual({ ...data, full: "Ann Lee", loud: "ANN", odd: [1, 3] });
  h.redo();
  expect([s.full, s.edits, h.currentIndex]).toEqual(["Bo Lee", 0, 1]);
});

it("so do persist, a patch from sync, and assign()", async () => {
  const error = vi.spyOn(console, "error");
  const r = make(), s = make();
  const stop = persist(r, "getters");
  r.first = "Bo";
  stop(); // saves
  expect(JSON.parse(localStorage.getItem("getters")!)).toEqual({ ...data, first: "Bo" });
  persist(s, "getters")();
  expect([s.full, s.edits, s.odd]).toEqual(["Bo Lee", 0, [1, 3]]);
  // `jods/persist` of 4.x saved the first value of a getter too
  const saved = JSON.stringify({ ...data, first: "Bo", loud: "ANN", full: "Ann Lee", odd: [] });
  const t = make(), items = new Map([["k", saved]]);
  persistAny({ getItem: (k) => items.get(k) ?? null, setItem: (k, v) => void items.set(k, v), removeItem: (k) => void items.delete(k) }, t, { key: "k", debounceMs: 0 });
  await vi.waitFor(() => expect(t.full).toBe("Bo Lee"));
  t.last = "Ray";
  await vi.waitFor(() => expect(JSON.parse(items.get("k")!)).toEqual({ ...data, first: "Bo", last: "Ray" }));
  expect(t.edits).toBe(0);
  const u = make();
  patch(u, { first: { __old: "Ann", __new: "Bo" }, loud: { __old: "ANN", __new: "BO" }, full: { __old: "Ann Lee", __new: "x" } } as any);
  assign(u, { last: "Ray", loud: "BO", full: "x" });
  expect([u.full, u.edits]).toEqual(["Bo Ray", 0]);
  expect(error).not.toHaveBeenCalled();
});

it("in a store inside a store, `this` is the inner one", () => {
  const inside = () => store({
    name: "inner",
    items: [{ p: 2 }],
    get total() {
      return this.items.reduce((sum, { p }) => sum + p, 0);
    },
    get label() {
      return `I am ${this.name}`;
    },
    size: computed(function (this: any): number {
      return this.items.length;
    }),
  });
  const cart = inside(), app = store({ name: "outer", part: { cart }, all: [inside()] }), seen: any[] = [];
  const is = { name: "inner", items: [{ p: 2 }], total: 2, label: "I am inner", size: 1 };
  onUpdate(app, () => void seen.push(json(app)));
  expect([json(app), json(app.part), json({ cart })]).toEqual([{ name: "outer", part: { cart: is }, all: [is] }, { cart: is }, { cart: is }]);
  cart.items.push({ p: 3 });
  const now = { ...is, items: [{ p: 2 }, { p: 3 }], total: 5, size: 2 };
  expect([json(app).part.cart, json(app.part).cart, seen.at(-1).part.cart]).toEqual([now, now, now]);
  expect(diff(app, store({ name: "outer", part: { cart: inside() }, all: [inside()] }))).toMatchObject({ part: { cart: { total: { __old: 5, __new: 2 } } } });
});

it("store() leaves the functions of the object alone", () => {
  const get = Object.freeze(function (this: any) {
    return this.a;
  });
  const make = (set: (this: any, to: number) => void) => store(Object.defineProperty({ a: 1 } as any, "b", { get, set, enumerable: true }));
  const one = make(function (to) {
    this.a = to;
  }), ten = make(function (to) {
    this.a = to * 10;
  });
  one.b = 2;
  ten.b = 2;
  expect([one.b, ten.b]).toEqual([2, 20]);
});

it("in a getState(), `this` of a getter is that copy", () => {
  const cart = store({ items: [{ p: 2 }, { p: 3 }], get total() {
    return this.items.reduce((sum, { p }) => sum + p, 0);
  } });
  expect(json({ cart: cart.getState() }).cart.total).toBe(5);
  const copy = store(cart.getState());
  copy.items = [{ p: 9 }];
  expect([copy.total, cart.total]).toEqual([9, 5]);
});

it("a `set` without a `get` hears of every value, also undefined", () => {
  const heard: any[] = [];
  const s: any = store({ set size(to: any) {
    heard.push(to);
  } });
  s.size = 1;
  s.size = undefined;
  s.size = undefined;
  expect(heard).toEqual([1, undefined, undefined]);
});

it("what a `set` further inside writes is heard, and json() has it", () => {
  const s = store({ box: { log: { n: 0 }, get size() {
    return this.log.n;
  }, set size(to) {
    this.log.n = to;
  } } });
  const seen: number[] = [];
  s.subscribe(() => seen.push(s.box.log.n));
  json(s);
  s.box.size = 5;
  expect([s.box.size, s.box.log.n, json(s).box.log.n]).toEqual([5, 5, 5]);
  expect(seen).toEqual([0, 5]);
});

it("the same for a `set` of the store without a `get`", () => {
  const s: any = store({ log: { n: 0 }, set size(to: number) {
    this.log.n = to;
  } });
  const seen: number[] = [];
  s.subscribe(() => seen.push(s.log.n));
  json(s);
  s.size = 5;
  expect([json(s).log.n, seen]).toEqual([5, [0, 5]]);
});

it("a `set` that writes a variable tells who reads the `get`", () => {
  let size = 1;
  const s = store({ box: { get size() {
    return size;
  }, set size(to) {
    size = to;
  } } });
  const seen: number[] = [];
  s.subscribe(() => seen.push(s.box.size));
  s.box.size = 2;
  expect(seen).toEqual([1, 2]);
});
