import "./dom.ts";
import assert from "node:assert/strict";
import { store, settled, computed } from "../src/core.ts";
import { html, each, mount } from "../src/html.ts";

const clean = (el: Element) => el.innerHTML.replace(/<!---->/g, "");
const s: any = store({
  title: "Todos",
  filter: "",
  rows: [{ id: 1, text: "a", done: false, tags: ["x"] }, { id: 2, text: "b", done: true, tags: [] }],
  left: computed((s: any) => s.rows.filter((r: any) => !r.done).length),
});
const el = document.createElement("div");
let renders = 0, rowRuns = 0;
mount(el, () => (renders++, html`
  <h1 class="t ${s.filter}">${s.title} (${s.left})</h1>
  <ul>${each(s.rows, (r: any) => (rowRuns++, html`<li class=${r.done ? "done" : null} @click=${() => (r.done = !r.done)}>${r.text}<i>${each(r.tags, (t: any) => html`<b>${t}</b>`)}</i></li>`))}</ul>
  ${s.rows.length ? null : html`<p>empty</p>`}
`));
const expect = () =>
  `<h1 class="t ${s.filter}">${s.title} (${s.left})</h1><ul>` +
  s.rows.map((r: any) => `<li${r.done ? ' class="done"' : ""}>${r.text}<i>${r.tags.map((t: any) => `<b>${t}</b>`).join("")}</i></li>`).join("") +
  `</ul>` + (s.rows.length ? "" : "<p>empty</p>");
assert.equal(clean(el), expect());
const li0 = el.querySelector("li")!;
renders = rowRuns = 0;
s.rows[1].text = "B";
await settled();
assert.equal(clean(el), expect());
assert.deepEqual([renders, rowRuns], [0, 1], "one row edit runs one row and no outer render");
(li0 as any).click();
await settled();
assert.equal(clean(el), expect());
assert.equal(s.rows[0].done, true);
s.rows.reverse();
await settled();
assert.equal(clean(el), expect());
assert.equal(el.querySelectorAll("li")[1], li0, "row kept its node");
s.rows[1].tags.push("y", "z"); await settled(); assert.equal(clean(el), expect());
s.rows.push({ id: 3, text: "c", done: false, tags: [] }); await settled(); assert.equal(clean(el), expect());
s.rows.splice(0, 3); await settled(); assert.equal(clean(el), expect());
s.title = "T"; s.filter = "f"; await settled(); assert.equal(clean(el), expect());
console.log("html ok");
