import { afterEach, expect, it, vi } from "vitest";
import { flush, json } from "../../index";
import { persist as big } from "../../live";
import { closeAll, device, open as openWith } from "../helpers/device";
afterEach(() => { closeAll(); vi.restoreAllMocks(); localStorage.clear(); });
const open = (d: any, start: any, how: any = big, key = "app") => openWith(d, start as any, key, how) as any;

it("6 after an error while everything comes in at the start, what is changed here is still saved", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const d = device(), a = open(d, { note: "", prefs: { dark: true, wide: true } });
  a.s.note = "one"; flush(); a.stop();
  const b = open(d, { note: "", prefs: Object.defineProperty({ wide: true }, "dark", { value: false, enumerable: true }) }); // cannot be written, as in test 8 of saving-2
  b.s.note = "two"; flush();
  b.stop();
  expect([error.mock.calls.length > 0, json(open(d, { note: "", prefs: { dark: true, wide: true } }).s).note]).toEqual([true, "two"]);
});

// Each place has its own object, as the docs say. Else a change is at two places here, and at one for the others and after a reload
const reload = (go: (s: any) => void, begin: () => any) => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const d = device(), a = open(d, begin()), b = open(d, begin()); d.hear();
  go(a.s); flush(); d.hear();
  const is = [json(a.s), json(b.s), json(open(d, begin()).s)];
  return is;
};
it("8 a list that is taken out and put back, and a row of it that is at another place by now", () => {
  const begin = () => ({ picked: null, rows: [{ id: 1, n: 0 }, { id: 2, n: 0 }] }) as any;
  const [page, other, later] = reload((s) => {
    const { rows } = s;
    s.picked = rows[0]; s.rows = []; flush();
    s.rows = rows; flush();
    s.rows[0].n = 5;
  }, begin);
  expect(other).toEqual(page);
  expect(later).toEqual(page);
});
it("9 a list that moves into something new, and a row of it goes to another place in the same turn", () => {
  const begin = () => ({ last: null, cart: { items: [{ id: 1, n: 0 }] }, orders: [] }) as any;
  const [page, other, later] = reload((s) => {
    s.last = s.cart.items[0];
    s.orders.push({ id: "a", items: s.cart.items });
    s.cart.items = []; flush();
    s.last.n = 5;
  }, begin);
  expect(other).toEqual(page);
  expect(later).toEqual(page);
});
it("11 the same with a change in that row: all that is changed later is still saved", () => {
  const begin = () => ({ last: null, cart: { items: [{ id: 1, n: 0 }] }, orders: [], note: "" }) as any, error = vi.spyOn(console, "error").mockImplementation(() => {});
  const [page, other, later] = reload((s) => {
    s.last = s.cart.items[0];
    s.last.n = 5;
    s.orders.push({ id: "a", items: s.cart.items });
    s.cart.items = []; flush();
    s.note = "later"; flush(); // was: old.filter is not a function, from now on for ever
  }, begin);
  expect([other, later, error.mock.calls.map(String)]).toEqual([page, page, []]);
});
it("12 a row that is chosen and changed in the same turn: who has it writes into the store after that too", () => {
  const begin = () => ({ picked: null, rows: [{ id: 1, n: 0 }] }) as any;
  const [page] = reload((s) => {
    const row = s.rows[0];
    s.picked = row;
    row.n = 1; flush();
    row.n = 2; // row was in neither of the two places any more
  }, begin);
  expect([page.picked.n, page.rows[0].n].sort()).toEqual([1, 2]);
});
