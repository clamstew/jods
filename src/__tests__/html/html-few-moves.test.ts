import { expect, it } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

/** Draws the list before, then after, and counts the rows that moved. */
function moves(before: number[], after: number[]): number {
  const root = document.createElement("div");
  const list = (ids: number[]) => html`<ul>${ids.map((id) => html`<li key=${id}>${id}</li>`)}</ul>`;
  render(root, list(before));
  const ul = root.firstElementChild!;
  const rows = new Map(before.map((id, i) => [id, ul.children[i]]));
  let count = 0;
  const { insertBefore } = ul;
  ul.insertBefore = function <T extends Node>(this: Node, node: T, at: Node | null): T {
    count++;
    return insertBefore.call(this, node, at) as T;
  };
  render(root, list(after));
  expect(Array.from(ul.children).map((li) => Number(li.textContent))).toEqual(after);
  for (const [i, id] of Array.from(after.entries())) if (rows.has(id)) expect(ul.children[i]).toBe(rows.get(id));
  return count;
}

const rows = Array.from({ length: 1000 }, (_, i) => i);

it("moves few rows for a small change of the order", () => {
  const swapped = [...rows];
  [swapped[1], swapped[998]] = [998, 1];
  expect(moves(rows, swapped)).toBeLessThan(5);
  expect(moves(rows, [...rows.slice(1), 0])).toBe(1);
  expect(moves(rows, [999, ...rows.slice(0, -1)])).toBe(1);
  const oneUp = [...rows];
  [oneUp[500], oneUp[501]] = [501, 500];
  expect(moves(rows, oneUp)).toBe(1);
  expect(moves(rows, rows)).toBe(0);
});

it("gives the right order for any change, with the same elements", () => {
  let seed = 7;
  const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
  const pick = () => {
    const all = Array.from({ length: 8 }, (_, i) => i);
    for (let i = 7; i > 0; i--) {
      const j = random(i + 1);
      [all[i], all[j]] = [all[j], all[i]];
    }
    return all.slice(0, random(9));
  };
  for (let i = 0; i < 500; i++) moves(pick(), pick());
});

it("keeps the list in its place when a row that moves removes the next one", () => {
  class Row extends HTMLElement {
    disconnectedCallback() {
      if (this.id === "one" && this.parentNode === null) document.getElementById("two")?.remove();
    }
  }
  customElements.define("few-moves-row", Row);
  const root = document.createElement("div");
  document.body.append(root);
  const list = (ids: string[]) =>
    html`<div>${ids.map((id) => html`<few-moves-row key=${id} id=${id}></few-moves-row>`)}<p>tail</p></div>`;
  render(root, list(["one", "two"]));
  render(root, list(["two", "one"]));
  flush();
  expect(root.querySelector("p")!.nextElementSibling).toBeNull();
  root.remove();
});
