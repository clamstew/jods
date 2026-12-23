// Preact with signals, written the way the signals docs suggest: a signal
// per field that changes, a keyed component per row.
import { h, render } from "preact";
import { signal } from "@preact/signals";
import { build } from "./data.js";

const rows = signal([]);
const make = (n) => build(n).map((r) => ({ id: r.id, label: signal(r.label) }));
function Row({ row }) {
  return h("tr", null,
    h("td", { class: "id" }, row.id),
    h("td", null, h("a", { onClick: () => (row.label.value += " !") }, row.label)),
    h("td", null, h("button", { onClick: () => (rows.value = rows.value.filter((r) => r !== row)) }, "x")));
}
function App() {
  return h("table", null, h("tbody", null, rows.value.map((r) => h(Row, { key: r.id, row: r }))));
}
window.impl = {
  name: "Preact + signals",
  mount(el) { render(h(App, null), el); },
  create(n) { rows.value = make(n); },
  edit(i) { rows.value[i].label.value += " !"; },
  swap(i, j) { const next = rows.value.slice(); const a = next[i]; next[i] = next[j]; next[j] = a; rows.value = next; },
  remove(i) { const next = rows.value.slice(); next.splice(i, 1); rows.value = next; },
  clear() { rows.value = []; },
  flush: async () => { await null; await null; await null; },
};
