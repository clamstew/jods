// What the review of 7.0 found about saving, tabs and undo. Each one says what is expected, and fails at cdb408eb2
import { afterEach, describe, expect, it, vi } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { persist as small } from "../../persist";
import { persist as big } from "../../live";
import { closeAll, device, later, open as openWith } from "../helpers/device";
afterEach(() => { closeAll(); vi.restoreAllMocks(); localStorage.clear(); });
const row = (id: any, more = {}) => ({ id, t: "row " + id, ...more });
const open = (d: any, start: any, how: any = small, key = "app") => openWith(d, start as any, key, how) as any;
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe("jods/persist", () => {
  it("1 nine tabs that each wrote once come to rest, and the last value stays", () => {
    const d = device(), tabs: any[] = [];
    for (let i = 0; i < 9; i++) { const t = open(d, { last: "" }); tabs.push(t); t.s.last = "tab " + i; flush(); }
    let rounds = 0;
    while (rounds < 50 && tabs.some((t) => t.news.length)) { tabs.forEach((t) => t.hear()); rounds++; }
    expect([rounds < 50, ...new Set(tabs.map((t) => t.s.last))]).toEqual([true, "tab 8"]);
  });
  it("1a two tabs with nearly the same random number are two tabs", () => {
    const d = device(), start = () => ({ n: 0, m: 0 });
    vi.spyOn(Math, "random").mockReturnValueOnce(0.5).mockReturnValueOnce(0.5 + 2 ** -30);
    const a = open(d, start()), b = open(d, start());
    let rounds = 0;
    a.s.n = 1; b.s.m = 1; flush();
    while (rounds < 50 && (a.news.length || b.news.length)) { a.hear(); b.hear(); rounds++; }
    expect([rounds < 50, json(a.s), json(b.s)]).toEqual([true, { n: 1, m: 1 }, { n: 1, m: 1 }]);
  });
  it("1b an old choice does not come back after eight page loads in another tab", () => {
    const d = device(), one = open(d, { theme: "auto", seen: [] });
    one.s.theme = "dark"; flush();
    for (let i = 0; i < 10; i++) { const t = open(d, { theme: "auto", seen: [] }); t.s.seen.push("page " + i); if (!i) t.s.theme = "light"; flush(); one.hear(); t.stop(); }
    expect(open(d, { theme: "auto", seen: [] }).s.theme).toBe("light");
  });
  it("2 undo of rows = rows.filter() leaves the row that another tab added", () => {
    const d = device(), start = () => ({ rows: [row(1), row(2)] }), a = open(d, start()), h = history(a.s), b = open(d, start());
    a.s.rows = a.s.rows.filter((r: any) => r.id !== 1); flush(); d.hear();
    b.s.rows.push(row(3)); flush(); d.hear();
    h.undo(); flush(); d.hear();
    expect(json(b.s).rows.map((r: any) => r.id)).toEqual([1, 2, 3]);
  });
  it("2b several steps with new lists and new rows, in both directions", () => {
    const d = device(), start = () => ({ rows: [row(1), row(2)], user: { name: "Ann", age: 1 } }), a = open(d, start()), h = history(a.s), b = open(d, start());
    a.s.rows.push(row(4)); flush();
    a.s.rows = a.s.rows.map((r: any) => (r.id === 2 ? { ...r, done: true } : r)); flush();
    a.s.rows = a.s.rows.filter((r: any) => r.id !== 1); flush();
    a.s.user = { ...a.s.user, name: "Eva" }; flush(); d.hear();
    b.s.rows.push(row(3)); b.s.rows.find((r: any) => r.id === 2).t = "from b"; b.s.user.age = 2; flush(); d.hear();
    const all = () => [json(b.s).rows.map((r: any) => r.id + (r.done ? "x" : "") + (r.t === "from b" ? "b" : "")).join(" "), json(b.s).user];
    const seen = [all()];
    for (let i = 0; i < 4; i++) { h.undo(); flush(); d.hear(); seen.push(all()); }
    expect(seen).toEqual([
      ["2xb 4 3", { name: "Eva", age: 2 }], ["2xb 4 3", { name: "Ann", age: 2 }], ["1 2xb 4 3", { name: "Ann", age: 2 }], ["1 2b 4 3", { name: "Ann", age: 2 }], ["1 2b 3", { name: "Ann", age: 2 }],
    ]);
    for (let i = 3; i >= 0; i--) { h.redo(); flush(); d.hear(); expect(all()).toEqual(seen[i]); }
    expect(json(a.s)).toEqual(json(b.s));
  });
  // 2c to 2f: found by random programs, after the first repair of 2
  it("2c what another tab does reaches the steps of undo, and changes nothing on this page", () => {
    const d = device(), start = () => ({ grid: [[0, 1], [2, 3]] }), a = open(d, start()), h = history(a.s), b = open(d, start());
    a.s.grid.shift(); flush(); d.hear();
    b.s.grid.unshift([5]); flush(); d.hear();
    expect([json(a.s).grid, json(b.s).grid]).toEqual([[[5], [2, 3]], [[5], [2, 3]]]);
    h.undo(); flush(); d.hear();
    expect(json(a.s)).toEqual(json(b.s));
  });
  it("2d an object that a step has moved to another key does not get what is written at its old key", () => {
    const d = device(), start = () => ({ x: { n: 1 }, y: { n: 2 } }) as any, a = open(d, start()), h = history(a.s), b = open(d, start());
    { const { y } = a.s; a.s.y = { n: 3 }; a.s.x = y; } flush(); d.hear();
    b.s.y.n = 4; flush(); d.hear();
    expect([json(a.s), json(b.s)]).toEqual([{ x: { n: 2 }, y: { n: 4 } }, { x: { n: 2 }, y: { n: 4 } }]);
    h.undo(); flush(); d.hear();
    expect(json(a.s)).toEqual(json(b.s));
  });
  it("2e the same number twice in a list: no gap comes into it, by undo or by two at the same time", () => {
    const d = device(), start = () => ({ numbers: [2, 2] }), a = open(d, start()), h = history(a.s), b = open(d, start());
    a.s.numbers = [2, 2, 1, 2]; flush(); d.hear();
    b.s.numbers.push(2); flush(); d.hear();
    expect(json(a.s).numbers).toEqual([2, 2, 1, 2, 2]);
    h.undo(); flush(); d.hear();
    expect([json(a.s).numbers.includes(undefined), json(b.s)]).toEqual([false, json(a.s)]);
    const e = device(), c = open(e, { numbers: [2, 2, 1, 2] }), f = open(e, { numbers: [2, 2, 1, 2] });
    c.s.numbers.length = 1; f.s.numbers.push(2); flush(); e.hear(); e.hear();
    expect([json(c.s).numbers.includes(undefined), json(f.s)]).toEqual([false, json(c.s)]);
    c.s.numbers = [2, 2, 1, 2]; flush(); e.hear();
    c.s.numbers.length = 1; f.s.numbers[3] = 7; flush(); e.hear(); e.hear();
    expect([json(c.s).numbers, json(f.s).numbers, json(open(e, { numbers: [] }).s).numbers]).toEqual([[2], [2], [2]]);
  });
  it("2f rows without an id: an example row in the code gives nothing to the saved row at its place", () => {
    const d = device(), start = () => ({ notes: [{ text: "Hello", color: "red" }, { text: "Bye" }], opts: { size: 1, fresh: true } }) as any, a = open(d, start());
    a.s.notes = [{ text: "mine" }, { text: "Bye" }]; a.s.opts = { size: 2 }; flush();
    expect(json(open(d, start()).s)).toEqual({ notes: [{ text: "mine" }, { text: "Bye" }], opts: { size: 2 } }); // `fresh` was there, and then it was not: it is not new
  });
  it("3 a key that is new in the code stays when a tab with the old code saves", () => {
    const d = device(), old = open(d, { theme: "light" }); old.s.theme = "dark"; flush();
    const next = open(d, { theme: "light", recent: [] }); d.hear();
    old.s.theme = "blue"; flush(); d.hear();
    expect(json(next.s)).toEqual({ theme: "blue", recent: [] });
  });
  it("4 what was saved is no undo step, also when persist() runs in a subscriber or while an element is made", async () => {
    localStorage.note = '{"text":"saved yesterday"}';
    const app = store({ open: false }); let note: any, h: any;
    later(onUpdate(app, () => { if (app.open && !note) { note = store({ text: "" }); h = history(note); later(small(note, "note")); } }));
    app.open = true; await tick();
    expect([note.text, h.canUndo]).toEqual(["saved yesterday", false]);
    h.undo(); await tick();
    expect(JSON.parse(localStorage.note).text).toBe("saved yesterday");
  });
  it("5 two tabs whose subscriber writes the time come to rest", () => {
    const d = device(), tabs = [open(d, { n: 0, at: 0 }), open(d, { n: 0, at: 0 })]; let time = 0, rounds = 0;
    for (const t of tabs) later(onUpdate(t.s, () => { json(t.s); t.s.at = ++time; }));
    tabs[0].s.n = 1; flush();
    for (; rounds < 50 && tabs.some((t) => t.news.length); rounds++) tabs.forEach((t) => t.hear());
    expect(rounds).toBeLessThan(50);
  });
  it("6 saves again when a getter that failed works again", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const start = () => ({ n: 0, items: [{ id: 1, user: { name: "Ann" } as any, get label() { return this.user.name; } }] }), d = device(), t = open(d, start());
    t.s.n = 1; flush();
    t.s.items[0].user = null; flush();
    t.s.items[0].user = { name: "Eva" }; t.s.n = 3; flush();
    expect(open(d, start()).s.n).toBe(3);
  });
  it("7 a row where the code has a text with its id: the rest is loaded, and not overwritten", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.app = JSON.stringify({ first: "saved", tags: [{ id: "red", n: 1 }], notes: ["a long text"] });
    const s: any = store({ first: "", tags: ["red"], notes: [] }); later(small(s, "app"));
    s.first = "typed"; flush();
    expect(JSON.parse(localStorage.app).notes).toEqual(["a long text"]);
  });
});
describe("jods/live", () => {
  it("8 rows that become texts are saved", () => {
    const d = device(), start = () => ({ tags: [{ id: "a", n: 1 }] as any[] }), t = open(d, start(), big);
    t.s.tags = ["a"]; flush(); t.stop();
    expect(json(open(d, start(), big).s)).toEqual({ tags: ["a"] });
  });
  it("9 undo of a step from before persist() leaves what others added since", () => {
    const d = device(), t = d.tab(), a: any = store({ rows: [row(1)] }), h = history(a);
    a.rows.push(row(2)); flush(); later(big(a, "app", t.storage));
    const b = open(d, { rows: [] }, big); d.hear(); t.hear();
    b.s.rows.push(row(3)); flush(); d.hear(); t.hear();
    expect(h.canUndo).toBe(false); // that step is no more: it did not know that others are there
    h.undo(); flush(); d.hear();
    expect(json(b.s).rows.map((r: any) => r.id)).toEqual([1, 2, 3]);
  });
  it("10 the shared store is inside of another store: undo leaves what others added", () => {
    const d = device(), t = d.tab(), board: any = store({ rows: [row(1)] }); store({ board, page: 1 });
    later(big(board, "app", t.storage));
    const h = history(board), b = open(d, { rows: [row(1)] }, big); d.hear(); t.hear();
    board.rows.push(row(2)); flush(); d.hear();
    b.s.rows.push(row(3)); flush(); d.hear(); t.hear();
    h.undo(); flush(); d.hear();
    expect(json(b.s).rows.map((r: any) => r.id)).toEqual([1, 3]);
  });
  it("10b history(cart) leaves the user alone when one store with both is saved", () => {
    const user: any = store({ name: "" }), cart: any = store({ items: [] }); later(big(store({ user, cart }) as any, "app", device().tab().storage));
    const h = history(cart); user.name = "Eva"; flush();
    expect(h.canUndo).toBe(false);
  });
  it("11 what a subscriber writes into another saved store, in answer to another tab, is saved", () => {
    const d = device(), own = device(), chat = open(d, { messages: [] }, big), other = open(d, { messages: [] }, big), seen = open(own, { unread: 0 }, big);
    later(onUpdate(chat.s, () => { seen.s.unread = chat.s.messages.length; }));
    other.s.messages.push(row(1)); flush(); d.hear();
    expect([seen.s.unread, open(own, { unread: 0 }, big).s.unread]).toEqual([1, 1]);
  });
});
