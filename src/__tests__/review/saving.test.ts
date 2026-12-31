// What the review of 7.0 found about saving, tabs and undo. Each one says what is expected, and fails at cdb408eb2
import { afterEach, describe, expect, it, vi } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { persist as small } from "../../persist";
import { persist as big, sync } from "../../live";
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
