// A card is open here, and another tab opens another one. In both tabs `open` is one of the cards
import { expect, it } from "vitest";
import { flush, json, store } from "../../index";
import { persist } from "../../persist";

const start = (): any => ({ cards: [{ id: 1, t: "one" }, { id: 2, t: "two" }, { id: 3, t: "three" }], open: null });
/** What another tab saves. */
const other = (key: string, change: (data: any) => void): void => {
  const data = JSON.parse(localStorage.getItem(key)!);
  change(data);
  const newValue = JSON.stringify(data);
  localStorage.setItem(key, newValue);
  window.dispatchEvent(new StorageEvent("storage", { key, newValue, storageArea: localStorage }));
  flush();
};

it("the open card changes, and the list stays as it is", () => {
  localStorage.clear();
  const s = store(start()), stop = persist(s, "board");
  s.open = s.cards[0];
  flush();
  other("board", (data) => (data.open = data.cards[1]));
  expect(json(s)).toEqual({ ...start(), open: { id: 2, t: "two" } });
  other("board", (data) => (data.open = null));
  expect(json(s)).toEqual(start());
  (stop as any)();
});

it("with the card in two stores that are saved", () => {
  localStorage.clear();
  const board = store({ cards: start().cards }), ui = store<any>({ open: null }), stops = [persist(board, "board"), persist(ui, "ui")];
  ui.open = board.cards[0];
  flush();
  other("ui", (data) => (data.open = { id: 2, t: "two" }));
  expect([json(board).cards, ui.open.id]).toEqual([start().cards, 2]);
  stops.forEach((stop: any) => stop());
});

it("a change inside of the open card still goes into the same object", () => {
  localStorage.clear();
  const s = store({ ...start(), open: { id: 7, t: "seven" } }), stop = persist(s, "board"), open = s.open;
  s.open.t = "7";
  flush();
  other("board", (data) => (data.open.t = "VII"));
  expect([s.open.t, s.open === open]).toEqual(["VII", true]);
  (stop as any)();
});
