// Development says it when an object is in two stores: only one of them hears of a change
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { json, store } from "../../index.dev";

let said: any;
beforeEach(() => void (said = vi.spyOn(console, "warn").mockImplementation(() => {})));
afterEach(() => said.mockRestore());
const board = (): any => store({ cards: [{ id: 1, t: "a", tags: ["x"] }, { id: 2, t: "b", tags: [] }] });

it("says where it is, once", () => {
  const b = board(), ui = store<any>({ panel: { open: null } });
  ui.panel.open = b.cards[1];
  expect(ui.panel.open.t).toBe("b");
  expect(said).not.toHaveBeenCalled();
  b.cards[1].t = "c";
  b.cards[1].t = "d";
  expect(said.mock.calls).toEqual([[expect.stringContaining('as "cards[1]" and as "panel.open"')]]);
});

it("says it for what the other store writes, and for a list in the object", () => {
  const b = board(), ui = store<any>({ open: null });
  ui.open = b.cards[0];
  void [b.cards[0].tags[0], ui.open.tags[0]];
  ui.open.tags.push("y");
  expect(said.mock.calls.flat().join()).toContain('as "open.tags" and as "cards[0].tags"');
});

it("says nothing when it was moved, copied, or kept by its id, or for a store in a store", () => {
  const a = board(), b = board(), form = store<any>({ draft: { id: 3, t: "", tags: [] } }), ui = store<any>({ open: null, id: null });
  const row = a.cards.shift();
  b.cards.push(row);
  b.cards.at(-1).t = "moved";
  form.draft.t = "new";
  b.cards.push(form.draft);
  form.draft = { id: 4, t: "", tags: [] };
  b.cards.at(-1).t = "sent";
  ui.open = json(b.cards[0]);
  ui.id = b.cards[1].id;
  b.cards[0].t = b.cards[1].t = "changed";
  const cart = store<any>({ items: [{ n: 1 }] }), app = store<any>({ cart });
  app.cart.items[0].n++;
  cart.items[0].n++;
  expect(said.mock.calls).toEqual([]);
});

it("reads values that are no objects as they are", () => {
  const odd = store<any>({ list: [null, NaN, 0, ""] });
  expect([...odd.list]).toEqual([null, NaN, 0, ""]);
});
