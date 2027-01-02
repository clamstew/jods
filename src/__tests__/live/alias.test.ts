// Repros from #734, #735 and #736, run against persist() of jods/live.
// Those issues were found in the small jods/persist. These tests show live keeps both cards,
// keeps tabs the same when a row with an id is aliased, and keeps another tab's edit on id 0 or "".
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flush, json } from "../../index";
import { history } from "../../history";
import { closeAll, device, open } from "../helpers/device";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("jods/live aliasing and id 0", () => {
  it("keeps both cards when objects without an id are aliased across tabs (#734)", () => {
    const d = device();
    const start = () => ({ cards: [{ title: "A" }, { title: "B" }], open: null as any });
    const a = open(d, start(), "board-a");
    a.s.open = a.s.cards[0];
    flush();
    const b = open(d, start(), "board-a");
    d.hear();
    b.s.open = b.s.cards[1];
    flush();
    d.hear();
    expect(json(a.s).cards).toEqual([{ title: "A" }, { title: "B" }]);
    expect(json(b.s).cards).toEqual([{ title: "A" }, { title: "B" }]);
    expect(json(a.s).open).toEqual({ title: "B" });
    expect(json(b.s).open).toEqual({ title: "B" });
  });

  it("keeps tabs the same when an object with an id is aliased (#735)", () => {
    const d = device();
    const start = () => ({
      cards: [
        { id: 1, title: "A" },
        { id: 2, title: "B" },
      ],
      open: null as any,
    });
    const a = open(d, start(), "board-c");
    a.s.open = a.s.cards[0];
    flush();
    const b = open(d, start(), "board-c");
    d.hear();
    b.s.cards[0].title = "Card-Updated";
    b.s.open.title = "Open-Draft";
    flush();
    d.hear();
    expect(json(a.s)).toEqual(json(b.s));
    expect(json(a.s).cards[0].title).toBe("Card-Updated");
    expect(json(a.s).open.title).toBe("Open-Draft");
  });

  it.each([0, ""])("undo keeps another tab's edit on a row with id %j (#736)", (id) => {
    const d = device();
    const start = () => ({
      items: [
        { id, title: id === 0 ? "zero" : "empty", done: false },
        { id: 1, title: "one", done: false },
      ],
    });
    const a = open(d, start(), "t1");
    const h1 = history(a.s);
    flush();
    const b = open(d, start(), "t1");
    d.hear();
    a.s.items = a.s.items.map((x: any) => (x.id === id ? { ...x, done: true } : x));
    flush();
    d.hear();
    b.s.items[0].title = "FROM-TAB-2";
    flush();
    d.hear();
    h1.undo();
    flush();
    d.hear();
    const want = { id, title: "FROM-TAB-2", done: false };
    expect(json(a.s).items[0]).toEqual(want);
    expect(json(b.s).items[0]).toEqual(want);
  });
});
