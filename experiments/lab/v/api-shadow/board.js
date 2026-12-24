import { element, html } from "lib";
import { page } from "./server.js"; // lab
const draw = (s) => {
  const { selected, filter } = s;
  const total = s.rows.reduce((sum, row) => sum + row.n, 0);
  const shown = s.rows.filter((row) => filter === "all" || (filter === "done") === row.done);
  return html`<h1 class="t ${filter}">${s.title}: ${total}</h1><ul>${shown.map((row, i) => html`<li key=${row.id} class=${row.id === selected ? "on" : ""} ?hidden=${row.n > 90}>
    <i @click=${() => { row.done = !row.done; }}>${i}</i>${row.done ? html`<s>${row.label}</s>` : row.label}
    <em>${i && shown[i - 1].n === row.n ? "same" : ""}</em>
    ${row.tags.map((tag) => html`<b>${tag.name}</b>`)}${row.note}<input .value=${row.label}></li>`)}</ul><p>${s.rows.length} ${s.meta.info && s.meta.info.text}</p>`;
};
element("task-board", draw);
// The harness looks at `root`, so it is told to look in the shadow root. // lab
let n = 0; console.warn = (m) => console.error(m); // lab
window.board = { start(root, first) { // lab
  root.setHTMLUnsafe(page("task-board", first, draw, "s" + n++)); // lab
  const el = root.firstChild, shadow = el.shadowRoot, s = el.state; if (!s) throw new Error("not upgraded"); // lab
  Object.defineProperty(root, "childNodes", { get: () => shadow.childNodes }); root.querySelectorAll = (q) => shadow.querySelectorAll(q); // lab
  return { run: (op) => op(s), json: () => JSON.stringify(s) }; } }; // lab
