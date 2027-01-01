// One row in two stores: components, saving and sharing
import { act, render as show } from "@testing-library/react";
import React from "react";
import { afterEach, expect, it } from "vitest";
import { useJods } from "../../frameworks/react/useJods";
import { define } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { flush, json, onUpdate, store } from "../../index";
import { sync } from "../../live";
import { serve } from "../../live/serve";
import { persist as save } from "../../persist";

afterEach(() => { localStorage.clear(); document.body.replaceChildren(); });
const world = () => {
  const board: any = store({ cards: [{ id: 1, title: "one", tags: ["a"] }, { id: 2, title: "two", tags: [] }] }), ui: any = store({ open: null });
  return { board, ui };
};

it("an element that reads the open card follows it, and so does the list", () => {
  const { board, ui } = world();
  define("row-two-stores", () => html`<ul>${board.cards.map((c: any) => html`<li key=${c.id} class=${c === ui.open ? "on" : ""}>${c.title}</li>`)}</ul><p>${ui.open?.title}${ui.open?.tags.length}</p>`);
  const el = document.body.appendChild(document.createElement("row-two-stores"));
  flush();
  ui.open = board.cards[0];
  flush();
  expect(el.querySelector(".on")!.textContent).toBe("one");
  ui.open.title = "uno";
  board.cards[0].tags.push("b");
  flush();
  expect(Array.from(el.querySelectorAll("li, p")).map((x) => x.textContent)).toEqual(["uno", "two", "uno2"]);
});

it("React: a component that uses only the one store follows a change made through the other", async () => {
  const { board, ui } = world();
  ui.open = board.cards[0];
  const Open = () => <b>{(useJods(ui) as any).open?.title}</b>, List = () => <i>{(useJods(board) as any).cards.map((c: any) => c.title).join()}</i>, Picked = () => <u>{useJods(ui, (u: any) => u.open.title)}</u>;
  const { container } = show(<><Open /><List /><Picked /></>);
  await act(async () => { board.cards[0].title = "by board"; });
  expect(container.innerHTML).toBe("<b>by board</b><i>by board,two</i><u>by board</u>");
  await act(async () => { ui.open.title = "by ui"; });
  expect(container.innerHTML).toBe("<b>by ui</b><i>by ui,two</i><u>by ui</u>");
});

it("what is saved is right in both", () => {
  const { board, ui } = world(), stops = [save(board, "board"), save(ui, "ui")];
  ui.open = board.cards[0];
  flush();
  ui.open.title = "x";
  flush();
  board.cards[0].tags.push("z");
  flush();
  const saved = (key: string) => JSON.parse(localStorage[key].split("\n")[0]);
  expect(saved("board").cards[0]).toEqual({ id: 1, title: "x", tags: ["a", "z"] });
  expect(saved("ui").open).toEqual({ id: 1, title: "x", tags: ["a", "z"] });
  stops.forEach((stop) => stop());
});

it("what somebody else changes in a shared store shows in the other one, and what is changed there is sent", () => {
  const end = (): any => ({ readyState: 1, on: {} as any, addEventListener(type: string, f: any) { this.on[type] = f; }, removeEventListener() {}, close() {} });
  const start = () => ({ cards: [{ id: "a", title: "one", tags: [] as any[] }] }), server: any = store(start());
  const connect = (data: any) => {
    const page = end(), there = end();
    page.send = (text: string) => there.on.message?.({ data: text });
    there.send = (text: string) => page.on.message?.({ data: text });
    serve(server, there);
    sync(data, page);
    page.on.open?.({});
    flush();
  };
  const ann: any = store(start()), bob: any = store(start()), ui: any = store({ open: null }), seen: any[] = [], h = history(ui);
  connect(ann);
  connect(bob);
  ui.open = bob.cards[0];
  onUpdate(ui, () => void seen.push(ui.open.title));
  flush();
  ann.cards[0].title = "by ann";
  flush();
  expect([server.cards[0].title, bob.cards[0].title, ui.open.title, seen.at(-1)]).toEqual(["by ann", "by ann", "by ann", "by ann"]);
  ui.open.title = "by bob";
  ui.open.tags.push("x");
  flush();
  expect([json(server.cards[0]), json(ann.cards[0])]).toEqual([{ id: "a", title: "by bob", tags: ["x"] }, { id: "a", title: "by bob", tags: ["x"] }]);
  h.undo();
  flush();
  expect(json(server.cards[0])).toEqual({ id: "a", title: "by ann", tags: [] });
});

it("a store in a row that is in two stores counts for both, and undo hears of it", () => {
  const { board, ui } = world(), inner: any = store({ n: 0 }), h = history(board), all: string[] = [];
  board.cards[0].more = inner;
  ui.open = board.cards[0];
  flush();
  onUpdate(ui, () => void all.push(JSON.stringify(json(ui))));
  inner.n = 1;
  flush();
  expect(all.at(-1)).toContain('"n":1');
  h.undo();
  flush();
  expect([inner.n, ui.open.more.n]).toEqual([0, 0]);
});

it("many stores that come and go with one row leave nothing behind that is asked", () => {
  const { board } = world();
  let runs = 0;
  for (let i = 0; i < 50; i++) {
    const own: any = store({ row: board.cards[0], open: false });
    const off = onUpdate(own, () => void (own.row.title, runs++));
    off();
  }
  runs = 0;
  board.cards[0].title = "x";
  flush();
  expect(runs).toBe(0);
});

it("who saves one store and then writes the time into the other does not go on for ever", () => {
  const { board, ui } = world();
  ui.open = board.cards[0];
  let runs = 0;
  onUpdate(board, () => { json(board); runs++; ui.savedAt = runs; });
  flush();
  runs = 0;
  board.cards[1].title = "x";
  flush();
  expect(runs).toBe(1);
});
