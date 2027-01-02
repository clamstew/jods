// What the review of 7.0 found about saving, tabs and undo. Each one says what is expected, and fails at cdb408eb2
import { afterEach, describe, expect, it, vi } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { history } from "../../history";
import { persist as big } from "../../live";
import { closeAll, device, later, open as openWith } from "../helpers/device";
afterEach(() => { closeAll(); vi.restoreAllMocks(); localStorage.clear(); });
const row = (id: any, more = {}) => ({ id, t: "row " + id, ...more });
const open = (d: any, start: any, how: any = big, key = "app") => openWith(d, start as any, key, how) as any;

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
