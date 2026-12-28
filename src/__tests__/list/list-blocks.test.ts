/** Blocks of rows that change their place: `jods/list` and lists in a template move only the smaller part. */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { html, render } from "../../html";
import { reconcileList } from "../../list";

let root: HTMLElement;
let moves = 0;
const numbers = (n: number) => Array.from({ length: n }, (_, i) => i);
const text = () => Array.from(root.children, (x) => Number(x.textContent));

beforeEach(() => {
  root = document.body.appendChild(document.createElement("ul"));
  moves = 0;
  const insertBefore = root.insertBefore;
  root.insertBefore = function (node: any, ref: any) {
    if (node.parentNode === root) moves++;
    return insertBefore.call(this, node, ref) as any;
  };
});
afterEach(() => document.body.replaceChildren());

const ways: [string, (rows: number[]) => void][] = [
  ["jods/list", (rows) => reconcileList(root, rows, (n) => n, (n, _, node) => node || Object.assign(document.createElement("li"), { textContent: String(n) }))],
  ["jods/html", (rows) => render(root, html`${rows.map((n) => html`<li key=${n}>${n}</li>`)}`)],
];

describe.each(ways)("blocks in %s", (_, draw) => {
  it.each([
    ["the last three to the start", [7, 8, 9, 0, 1, 2, 3, 4, 5, 6], 3],
    ["the first three to the end", [3, 4, 5, 6, 7, 8, 9, 0, 1, 2], 3],
    ["one from the start to the end", [1, 2, 3, 4, 5, 6, 7, 8, 9, 0], 1],
    ["two that change places", [0, 8, 2, 3, 4, 5, 6, 7, 1, 9], 2],
    ["two blocks that change places", [0, 6, 7, 8, 3, 4, 5, 1, 2, 9], 5],
    ["every second one first", [0, 2, 4, 6, 8, 1, 3, 5, 7, 9], 4],
    ["all the other way round", [9, 8, 7, 6, 5, 4, 3, 2, 1, 0], 9],
  ])("%s", (_, rows, most) => {
    draw(numbers(10));
    const before = Array.from(root.children);
    draw(rows);
    expect(text()).toEqual(rows);
    expect(Array.from(root.children)).toEqual(rows.map((n) => before[n]));
    expect(moves).toBeLessThanOrEqual(most);
  });

  it("5,000 rows with the second half first", () => {
    const rows = numbers(5000);
    draw(rows);
    const first = root.children[0], other = [...rows.slice(2500), ...rows.slice(0, 2500)];
    draw(other);
    expect(text()).toEqual(other);
    expect([root.children[2500] === first, moves]).toEqual([true, 2500]);
  });
});
