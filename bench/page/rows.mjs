// The same table in each library, written the way its own guide says.
// Every version has: set(rows), edit(id), tenth(), select(id), swap(), remove(id), add(rows), reverse().
import { folder, next } from "../packages.mjs";

const plain = `
const swapped = (rows) => { const next = [...rows]; [next[1], next[998]] = [next[998], next[1]]; return next; };`;

/** jods: the store holds the rows, and one element draws the table. */
const jods = (name) => `
import { store } from "${name}";
import { JodsElement, define } from "${name}/element";
import { html } from "${name}/html";
const s = store({ rows: [], selected: 0 });
class App extends JodsElement {
  render() {
    const { rows, selected } = s;
    return html\`<table>\${rows.map((row) => html\`<tr key=\${row.id} class=\${row.id === selected ? "on" : ""}>
      <td>\${row.id}</td><td>\${row.label}</td><td><button @click=\${() => app.remove(row.id)}>x</button></td></tr>\`)}</table>\`;
  }
}
define("x-app", App);
document.body.append(document.createElement("x-app"));
const app = window.app = {
  set: (rows) => { s.rows = rows; },
  edit: (id) => { s.rows.find((row) => row.id === id).label += "!"; },
  tenth: () => { for (let i = 0; i < s.rows.length; i += 10) s.rows[i].label += "!"; },
  select: (id) => { s.selected = id; },
  swap: () => { const { rows } = s; const one = rows[1]; rows[1] = rows[998]; rows[998] = one; },
  remove: (id) => { s.rows.splice(s.rows.findIndex((row) => row.id === id), 1); },
  add: (rows) => { s.rows.push(...rows); },
  reverse: () => { s.rows.reverse(); },
};`;

/** jods for large tables: one element per row, so a change draws one row. */
const jodsRows = (name) => jods(name)
  .replace("class App", `class Row extends JodsElement {
  static props = { row: null };
  render() {
    const { row } = this;
    return html\`<td>\${row.id}</td><td>\${row.label}</td><td><button @click=\${() => app.remove(row.id)}>x</button></td>\`;
  }
}
define("x-row", Row);
class App`)
  .replace(/<tr key=[\s\S]*?<\/tr>/, '<x-row key=\\${row.id} class=\\${row.id === selected ? "on" : ""} .row=\\${row}></x-row>'.replaceAll("\\$", "$"))
  .replace("<table>", "<div class=table>").replace("</table>", "</div>");

/** jods 5: the same table with a row function in row(), so a change draws one row. */
const jodsRow = (name) => jods(name)
  .replace("import { html }", "import { html, row }")
  .replace("class App", `const line = row((item) => html\`<tr key=\${item.id} class=\${item.id === s.selected ? "on" : ""}>
      <td>\${item.id}</td><td>\${item.label}</td><td><button @click=\${() => app.remove(item.id)}>x</button></td></tr>\`);
class App`)
  .replace("const { rows, selected } = s;", "const { rows } = s;")
  .replace(/\$\{rows\.map\(\(row\)[\s\S]*?<\/tr>`\)\}/, "${rows.map(line)}");

/** jods 5: the same table with a function in the hole of the label, so an edit draws one row. both: and one for the class, so selecting does not draw the table. */
const jodsHoles = (name, both) => {
  const code = jods(name).replace("${row.label}", "${() => row.label}");
  return both ? code.replace("const { rows, selected } = s;", "const { rows } = s;").replace('class=${row.id === selected ? "on" : ""}', 'class=${() => (row.id === s.selected ? "on" : "")}') : code;
};

const preact = `
import { h, render } from "preact";
import { useState } from "preact/hooks";
${plain}
let setRows, setSelected;
function App() {
  const [rows, r] = useState([]); const [selected, s] = useState(0);
  setRows = r; setSelected = s;
  return h("table", null, rows.map((row) => h("tr", { key: row.id, class: row.id === selected ? "on" : "" },
    h("td", null, row.id), h("td", null, row.label), h("td", null, h("button", { onClick: () => app.remove(row.id) }, "x")))));
}
render(h(App), document.body);
const app = window.app = {
  set: (rows) => setRows(rows),
  edit: (id) => setRows((rows) => rows.map((row) => (row.id === id ? { ...row, label: row.label + "!" } : row))),
  tenth: () => setRows((rows) => rows.map((row, i) => (i % 10 ? row : { ...row, label: row.label + "!" }))),
  select: (id) => setSelected(id),
  swap: () => setRows(swapped),
  remove: (id) => setRows((rows) => rows.filter((row) => row.id !== id)),
  add: (more) => setRows((rows) => [...rows, ...more]),
  reverse: () => setRows((rows) => [...rows].reverse()),
};`;

/** The same with memo(): a row draws only when it has changed. */
const preactRows = preact
  .replace('import { useState } from "preact/hooks";', `import { useState } from "preact/hooks";
import { memo } from "preact/compat";
const Row = memo(({ row, on }) => h("tr", { class: on ? "on" : "" },
  h("td", null, row.id), h("td", null, row.label), h("td", null, h("button", { onClick: () => app.remove(row.id) }, "x"))));`)
  .replace(/rows\.map\(\(row\) => h\("tr"[\s\S]*?"x"\)\)\)\)\)/, 'rows.map((row) => h(Row, { key: row.id, row, on: row.id === selected })))');

/** Preact with signals: each label is a signal, so a change writes one text. */
const signals = `
import { h, render } from "preact";
import { signal, useComputed, batch } from "@preact/signals";
${plain}
const rows = signal([]), selected = signal(0);
const live = (more) => more.map((row) => ({ id: row.id, label: signal(row.label) }));
const Row = ({ row }) => {
  const on = useComputed(() => (selected.value === row.id ? "on" : ""));
  return h("tr", { class: on }, h("td", null, row.id), h("td", null, row.label), h("td", null, h("button", { onClick: () => app.remove(row.id) }, "x")));
};
const App = () => h("table", null, rows.value.map((row) => h(Row, { key: row.id, row })));
render(h(App), document.body);
const app = window.app = {
  set: (more) => { rows.value = live(more); },
  edit: (id) => { rows.value.find((row) => row.id === id).label.value += "!"; },
  tenth: () => batch(() => { for (let i = 0; i < rows.value.length; i += 10) rows.value[i].label.value += "!"; }),
  select: (id) => { selected.value = id; },
  swap: () => { rows.value = swapped(rows.value); },
  remove: (id) => { rows.value = rows.value.filter((row) => row.id !== id); },
  add: (more) => { rows.value = [...rows.value, ...live(more)]; },
  reverse: () => { rows.value = [...rows.value].reverse(); },
};`;

const lit = `
import { LitElement, html } from "lit";
import { repeat } from "lit/directives/repeat.js";
${plain}
class App extends LitElement {
  static properties = { rows: { state: true }, selected: { state: true } };
  constructor() { super(); this.rows = []; this.selected = 0; }
  createRenderRoot() { return this; }
  render() {
    return html\`<table>\${repeat(this.rows, (row) => row.id, (row) => html\`<tr class=\${row.id === this.selected ? "on" : ""}>
      <td>\${row.id}</td><td>\${row.label}</td><td><button @click=\${() => app.remove(row.id)}>x</button></td></tr>\`)}</table>\`;
  }
}
customElements.define("x-app", App);
const el = document.createElement("x-app");
document.body.append(el);
const app = window.app = {
  set: (rows) => { el.rows = rows; },
  edit: (id) => { el.rows = el.rows.map((row) => (row.id === id ? { ...row, label: row.label + "!" } : row)); },
  tenth: () => { el.rows = el.rows.map((row, i) => (i % 10 ? row : { ...row, label: row.label + "!" })); },
  select: (id) => { el.selected = id; },
  swap: () => { el.rows = swapped(el.rows); },
  remove: (id) => { el.rows = el.rows.filter((row) => row.id !== id); },
  add: (more) => { el.rows = [...el.rows, ...more]; },
  reverse: () => { el.rows = [...el.rows].reverse(); },
};`;

/** No library: every change writes exactly what it has to. */
const byHand = `
const template = document.createElement("template");
template.innerHTML = "<tr><td> </td><td> </td><td><button>x</button></td></tr>";
class App extends HTMLElement {
  connectedCallback() { this.table = this.appendChild(document.createElement("table")); this.on = null; }
  row({ id, label }) {
    const tr = template.content.firstChild.cloneNode(true);
    tr.id = "r" + id;
    tr.children[0].firstChild.data = id;
    tr.children[1].firstChild.data = label;
    tr.children[2].firstChild.addEventListener("click", () => app.remove(id));
    return tr;
  }
}
customElements.define("x-app", App);
const el = document.createElement("x-app");
document.body.append(el);
const find = (id) => document.getElementById("r" + id);
const label = (tr) => { tr.children[1].firstChild.data += "!"; };
const app = window.app = {
  set: (rows) => { el.table.replaceChildren(...rows.map((row) => el.row(row))); },
  edit: (id) => label(find(id)),
  tenth: () => { const { children } = el.table; for (let i = 0; i < children.length; i += 10) label(children[i]); },
  select: (id) => { if (el.on) el.on.className = ""; el.on = find(id); el.on.className = "on"; },
  swap: () => { const { children } = el.table; const one = children[1], two = children[998], after = two.nextSibling; el.table.insertBefore(two, one); el.table.insertBefore(one, after); },
  remove: (id) => find(id).remove(),
  add: (rows) => { el.table.append(...rows.map((row) => el.row(row))); },
  reverse: () => { el.table.replaceChildren(...[...el.table.children].reverse()); },
};`;

export const versions = next ? {
  "jods 4.7.1": jods("jods-4.7"),
  next: jods("jods-next"),
  "next, label in a function": jodsHoles("jods-next"),
  "next, label and class in functions": jodsHoles("jods-next", true),
  "next, row()": jodsRow("jods-next"),
  "Preact with signals": signals,
} : {
  "By hand": byHand,
  jods: jods("jods"),
  "jods, an element per row": jodsRows("jods"),
  "jods 4.4": jods("jods-4.4"),
  "jods 4.0": jods("jods-4.0"),
  "jods 3.4": jods("jods-3.4"),
  Lit: lit,
  Preact: preact,
  "Preact, memo rows": preactRows,
  "Preact with signals": signals,
};
export const resolveDir = folder;
