// A card is open here, and another tab opens another one. In both tabs `open` is one of the cards
import { afterEach, expect, it } from "vitest";
import { flush, json } from "../../index";
import { closeAll, device, open } from "../helpers/device";

afterEach(() => {
  closeAll();
  localStorage.clear();
});

const start = (): any => ({ cards: [{ id: 1, t: "one" }, { id: 2, t: "two" }, { id: 3, t: "three" }], open: null });

it("the open card changes, and the list stays as it is", () => {
  const d = device(), a = open(d, start(), "board"), b = open(d, start(), "board");
  a.s.open = a.s.cards[0];
  flush();
  d.hear();
  b.s.open = b.s.cards[1];
  flush();
  d.hear();
  expect(json(a.s)).toEqual({ ...start(), open: { id: 2, t: "two" } });
  expect(json(b.s)).toEqual(json(a.s));
  b.s.open = null;
  flush();
  d.hear();
  expect(json(a.s)).toEqual(start());
});

it("with the card in two stores that are saved", () => {
  const d = device();
  const boardA = open(d, { cards: start().cards }, "board"), uiA = open(d, { open: null }, "ui");
  open(d, { cards: start().cards }, "board");
  const uiB = open(d, { open: null }, "ui");
  uiA.s.open = boardA.s.cards[0];
  flush();
  d.hear();
  uiB.s.open = { id: 2, t: "two" };
  flush();
  d.hear();
  expect([json(boardA.s).cards, uiA.s.open.id, uiB.s.open.id]).toEqual([start().cards, 2, 2]);
});

it("a change inside of the open card still goes into the same object", () => {
  const d = device(), a = open(d, { ...start(), open: { id: 7, t: "seven" } }, "board"), b = open(d, { ...start(), open: { id: 7, t: "seven" } }, "board");
  const kept = a.s.open;
  a.s.open.t = "7";
  flush();
  d.hear();
  b.s.open.t = "VII";
  flush();
  d.hear();
  expect([a.s.open.t, a.s.open === kept]).toEqual(["VII", true]);
});
