/** @vitest-environment jsdom */
// A component for a row is imported by the one for the list, so its define() runs first: before anybody can give it its row
import { expect, it } from "vitest";
import { store } from "../../index";
import { define } from "../../element";
import { html } from "../../html/hydrate";
const wait = () => new Promise((r) => setTimeout(r));
let n = 0;
it.each([["the row first, as with import", true, false], ["the list first", false, false], ["the row first, in a shadow root", true, true]])("what somebody typed before the script was there stays: %s", async (_, rowFirst, shadow) => {
  const s = store({ rows: [{ t: "Milk", tags: ["x", "y"] }] }), a = `my-list${++n}`, b = `my-row${n}`, main = document.body.appendChild(document.createElement("main"));
  const row = `<${b}><b>Milk</b><i>x</i><i>y</i><input value="Milk"></${b}>`;
  let inside: any;
  if (shadow) { main.innerHTML = `<${a}></${a}>`; inside = main.firstElementChild!.attachShadow({ mode: "open" }); inside.innerHTML = row; } else { main.innerHTML = `<${a}>${row}</${a}>`; inside = main; }
  const field = inside.querySelector("input")!;
  field.value = "typed"; field.focus();
  const defineRow = () => define(b, { row: null as any }, ({ row }) => html`<b>${row?.t}</b>${row?.tags.map((t: string) => html`<i>${t}</i>`)}<input value=${row?.t}>`);
  const strings: any = [`<${b} .row=`, `></${b}>`]; strings.raw = strings;
  const defineList = () => { define(a, () => html`${s.rows.map((r) => html(strings, r))}`); if (shadow) (customElements.get(a) as any).shadow = true; };
  if (shadow) { const C: any = class extends (await import("../../element")).JodsElement { static shadow = true; render() { return html`${s.rows.map((r) => html(strings, r))}`; } }; defineRow(); C.define(a); }
  else for (const go of rowFirst ? [defineRow, defineList] : [defineList, defineRow]) go();
  await wait();
  expect(inside.querySelector("input")).toBe(field);
  expect(field.value).toBe("typed");
  s.rows[0].t = "Tea"; s.rows[0].tags.push("z"); await wait();
  expect(inside.querySelector("b")!.textContent).toBe("Tea");
  expect(inside.querySelectorAll("i").length).toBe(3);
  expect(inside.querySelectorAll("input").length).toBe(1);
  main.remove();
});
import { render } from "../../html/hydrate";
it.each([["rows only", (rows: any) => html`<table>${rows}</table>`], ["a head, then rows", (rows: any) => html`<table>
  <thead><tr><th>A</th></tr></thead>
  ${rows}
</table>`]])("a table without <tbody> in the template: the browser makes one, and the rows stay: %s", (_, table) => {
  const row = (x: string) => html`<tr key=${x}><td>${x}</td><td><input value=${x}></td></tr>`, draw = (...list: string[]) => render(root, table(list.map(row)));
  const root = document.body.appendChild(document.createElement("main"));
  root.innerHTML = `<table>${_ === "rows only" ? "" : "\n<thead><tr><th>A</th></tr></thead>\n"}<tr><td>a</td><td><input value="a"></td></tr>\n<tr><td>b</td><td><input value="b"></td></tr></table>`;
  const [a, b] = Array.from(root.querySelectorAll("input"));
  a.value = "typed";
  draw("a", "b");
  expect(Array.from(root.querySelectorAll("input"))).toEqual([a, b]);
  expect(root.querySelector("input")).toBe(a);
  expect(a.value).toBe("typed");
  draw("c", "b", "a");
  const now = Array.from(root.querySelectorAll("input"));
  expect(now[1] === b && now[2] === a).toBe(true);
  expect(Array.from(root.querySelectorAll("td:first-child"), (x) => x.textContent)).toEqual(["c", "b", "a"]);
  draw(); expect(root.querySelectorAll("td").length).toBe(0);
  draw("z"); expect(root.querySelectorAll("td").length).toBe(2);
  root.remove();
});
it.each([
  [".innerHTML", (v: string) => html`<article .innerHTML=${v}></article><input value="x">`, "<p>one <b>two</b></p>"],
  [".textContent", (v: string) => html`<p .textContent=${v}></p><input value="x">`, "one"],
])("an element that gets what is in it by %s stays", (_, draw, text) => {
  const root = document.body.appendChild(document.createElement("main"));
  render(root, draw(text)); const server = root.innerHTML; root.remove();
  const page = document.body.appendChild(document.createElement("main")); page.innerHTML = server;
  const [el, field] = Array.from(page.children) as any, inside = el.firstChild; field.value = "typed";
  render(page, draw(text));
  expect(page.children[1] === field && field.value).toBe("typed");
  expect(page.firstElementChild === el && el.firstChild === inside).toBe(true);
  render(page, draw("new"));
  expect(el.innerHTML).toBe("new");
  page.remove();
});
