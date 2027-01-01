import { FASTElement, html, repeat, observable, Updates } from "@microsoft/fast-element";

const rowTemplate = html`<tr><td>${(x) => x.id}</td><td>${(x) => x.label}</td></tr>`;
const template = html`<table><tbody>${repeat((x) => x.rows, rowTemplate)}</tbody></table>`;

class BenchTable extends FASTElement {
  rows = [];
}
observable(BenchTable.prototype, "rows");

FASTElement.define(BenchTable, {
  name: "x-bench",
  template,
  shadowOptions: null,
});

const el = document.createElement("x-bench");
document.body.append(el);

window.bench = {
  set(rows) { el.rows = rows; },
  updateAll() { el.rows = el.rows.map((r) => ({ id: r.id, label: r.label + "!" })); },
  swap() {
    const next = el.rows.slice();
    const tmp = next[1];
    next[1] = next[998];
    next[998] = tmp;
    el.rows = next;
  },
  tickOne() {
    const next = el.rows.slice();
    const r = next[500];
    next[500] = { id: r.id, label: r.label + "!" };
    el.rows = next;
  },
  removeOne() {
    const next = el.rows.slice();
    next.splice(500, 1);
    el.rows = next;
  },
  waitCommit() { return Updates.next(); },
};
