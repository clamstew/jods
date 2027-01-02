import { Element } from "@lume/element";
import { createSignal, createComponent, Index } from "solid-js";
import html from "solid-js/html";

class BenchTable extends Element {
  hasShadow = false;
  constructor() {
    super();
    const [rows, setRows] = createSignal([]);
    this._rows = rows;
    this._setRows = setRows;
  }
  get rows() { return this._rows(); }
  set rows(v) { this._setRows(v); }
  template = () => {
    const getRows = this._rows;
    return html`<table><tbody>${() =>
      createComponent(Index, {
        get each() { return getRows(); },
        children: (row) => html`<tr><td>${() => row().id}</td><td>${() => row().label}</td></tr>`,
      })
    }</tbody></table>`;
  };
}

customElements.define("x-bench", BenchTable);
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
};
