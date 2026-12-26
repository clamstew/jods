import { expect, it, vi } from "vitest";
import { computed, json, onUpdate, store } from "../../../index";
import { history } from "../../../history";
import { JodsElement } from "../../../element";
import { bare } from "../../../core/store/engine";

const tick = () => new Promise<void>((r) => setTimeout(r));
let uid = 0;
const uniqueName = (prefix: string) => `${prefix}-${++uid}`;

it("0-write repeat reads evaluate the getter once", () => {
  let n = 0;
  const s = store({
    a: 1,
    get twice() {
      n++;
      return this.a * 2;
    },
  });
  expect(s.twice).toBe(2);
  expect(s.twice).toBe(2);
  expect(s.twice).toBe(2);
  expect(n).toBe(1);
});

it("an unrelated-key write does not re-evaluate", () => {
  let n = 0;
  const s = store({
    a: 1,
    b: 0,
    get twice() {
      n++;
      return this.a * 2;
    },
  });
  expect(s.twice).toBe(2);
  s.b = 9;
  s.b++;
  expect(s.twice).toBe(2);
  expect(n).toBe(1);
});

it("a dependency write re-evaluates", () => {
  let n = 0;
  const s = store({
    a: 1,
    get twice() {
      n++;
      return this.a * 2;
    },
  });
  expect(s.twice).toBe(2);
  s.a = 3;
  expect(s.twice).toBe(6);
  expect(n).toBe(2);
});

it("chained native getters share the cache rules", () => {
  let fullN = 0, loudN = 0;
  const s = store({
    first: "Ann",
    last: "Lee",
    get full() {
      fullN++;
      return `${this.first} ${this.last}`;
    },
    get loud() {
      loudN++;
      return this.full.toUpperCase();
    },
  });
  expect(s.loud).toBe("ANN LEE");
  expect(s.loud).toBe("ANN LEE");
  expect([fullN, loudN]).toEqual([1, 1]);
  s.last = "Ray";
  expect(s.loud).toBe("ANN RAY");
  expect([fullN, loudN]).toEqual([2, 2]);
});

it("getter+setter still works, and the get cache follows the set", () => {
  let n = 0;
  const s = store({
    first: "Ann",
    edits: 0,
    get loud() {
      n++;
      return this.first.toUpperCase();
    },
    set loud(to: string) {
      this.first = to[0] + to.slice(1).toLowerCase();
      this.edits++;
    },
  });
  expect(s.loud).toBe("ANN");
  expect(n).toBe(1);
  s.loud = "BO";
  expect([s.first, s.loud, s.edits, n]).toEqual(["Bo", "BO", 1, 2]);
});

it("a throwing getter does not stick; the next read retries", () => {
  let ok = false, n = 0;
  const s = store({
    a: 1,
    get risky() {
      n++;
      if (!ok) throw new Error("boom");
      return this.a;
    },
  });
  expect(() => s.risky).toThrow("boom");
  expect(() => s.risky).toThrow("boom");
  expect(n).toBe(2);
  ok = true;
  expect(s.risky).toBe(1);
  expect(s.risky).toBe(1);
  expect(n).toBe(3);
});

it("a getter can read another store and re-evaluate when that store writes", () => {
  let n = 0;
  const tax = store({ rate: 10 });
  const cart = store({
    price: 100,
    get total() {
      n++;
      return this.price + tax.rate;
    },
  });
  expect(cart.total).toBe(110);
  expect(cart.total).toBe(110);
  expect(n).toBe(1);
  tax.rate = 20;
  expect(cart.total).toBe(120);
  expect(n).toBe(2);
});

it("subscribe / onUpdate only re-run when a getter dependency changes", () => {
  const s = store({
    a: 1,
    b: 0,
    get twice() {
      return this.a * 2;
    },
  });
  const viaSub = vi.fn(() => void s.twice);
  const viaOn = vi.fn(() => void s.twice);
  s.subscribe(viaSub);
  onUpdate(s, viaOn);
  viaSub.mockClear();
  viaOn.mockClear();
  s.b = 5;
  expect(viaSub).not.toHaveBeenCalled();
  expect(viaOn).not.toHaveBeenCalled();
  s.a = 2;
  expect(viaSub).toHaveBeenCalledTimes(1);
  expect(viaOn).toHaveBeenCalledTimes(1);
  expect(s.twice).toBe(4);
});

it("deep / Slot: subscribe hears nested writes reached only through a getter", () => {
  const s = store({
    list: [1, 2, 3],
    get odd() {
      return this.list.filter((n) => n % 2);
    },
  });
  const seen: number[][] = [];
  s.subscribe(() => seen.push(s.odd.slice()));
  s.list.push(5);
  expect(seen.at(-1)).toEqual([1, 3, 5]);
  s.list[0] = 8;
  expect(seen.at(-1)).toEqual([3, 5]);
});

it("computed() that reads a native getter stays in sync", () => {
  let getN = 0;
  const s: any = store({
    a: 1,
    get twice() {
      getN++;
      return this.a * 2;
    },
    four: computed(() => s.twice * 2),
  });
  expect(s.four).toBe(4);
  expect(getN).toBe(1);
  expect(s.four).toBe(4);
  expect(getN).toBe(1);
  s.a = 3;
  expect(s.four).toBe(12);
  expect(getN).toBe(2);
});

it("json() sees the memoized value; history undo leaves the getter key alone", () => {
  let n = 0;
  const s = store({
    first: "Ann",
    last: "Lee",
    get full() {
      n++;
      return `${this.first} ${this.last}`;
    },
  });
  const h = history(s);
  expect(json(s)).toEqual({ first: "Ann", last: "Lee", full: "Ann Lee" });
  expect(n).toBe(1);
  expect(s.full).toBe("Ann Lee");
  expect(n).toBe(1);
  // getState() plain copy uses the same fn with a different `this` (single-slot thrash)
  expect(json(s.getState())).toEqual({ first: "Ann", last: "Lee", full: "Ann Lee" });
  expect(s.full).toBe("Ann Lee");
  s.first = "Bo";
  h.undo();
  expect(json(s)).toEqual({ first: "Ann", last: "Lee", full: "Ann Lee" });
  // undo must not materialize `full` as data on the raw object
  expect(Object.getOwnPropertyDescriptor(bare(s), "full")?.value?.[Symbol.for("jods.cv")]).toBe(true);
});

it("getState() copy into store() gets its own memo (does not share the original cache)", () => {
  const cart = store({
    items: [{ p: 2 }, { p: 3 }],
    get total() {
      return this.items.reduce((sum, { p }) => sum + p, 0);
    },
  });
  expect(cart.total).toBe(5);
  const copy = store(cart.getState());
  copy.items = [{ p: 9 }];
  expect([copy.total, cart.total]).toEqual([9, 5]);
});

it("JodsElement that only reads a getter does not paint on an unrelated write", async () => {
  let paints = 0;
  const s = store({
    a: 1,
    noise: 0,
    get twice() {
      return this.a * 2;
    },
  });
  class OnlyGetterEl extends JodsElement {
    store = s;
    render() {
      paints++;
      this.textContent = String(s.twice);
    }
  }
  OnlyGetterEl.define(uniqueName("only-getter-el"));
  const el = new OnlyGetterEl();
  document.body.appendChild(el);
  expect(el.textContent).toBe("2");
  paints = 0;
  s.noise = 1;
  await tick();
  expect(paints).toBe(0);
  expect(el.textContent).toBe("2");
  s.a = 4;
  await tick();
  expect(el.textContent).toBe("8");
  expect(paints).toBeGreaterThan(0);
  el.remove();
});
