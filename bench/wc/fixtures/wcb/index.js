import { WebComponent, html } from "web-component-base";

class BenchTable extends WebComponent {
  static props = { rows: [] };
  get template() {
    return html`<table><tbody>${this.props.rows.map(
      (row) => html`<tr key=${row.id}><td>${row.id}</td><td>${row.label}</td></tr>`
    )}</tbody></table>`;
  }
}

customElements.define("x-bench", BenchTable);
const el = document.createElement("x-bench");
document.body.append(el);

window.bench = {
  set(rows) { el.props.rows = rows; },
  updateAll() { el.props.rows = el.props.rows.map((r) => ({ id: r.id, label: r.label + "!" })); },
  swap() {
    const next = el.props.rows.slice();
    const tmp = next[1];
    next[1] = next[998];
    next[998] = tmp;
    el.props.rows = next;
  },
  tickOne() {
    const next = el.props.rows.slice();
    const r = next[500];
    next[500] = { id: r.id, label: r.label + "!" };
    el.props.rows = next;
  },
  removeOne() {
    const next = el.props.rows.slice();
    next.splice(500, 1);
    el.props.rows = next;
  },
};
