import { store } from "jods";
import { JodsElement, define } from "jods/element";
import { html } from "jods/html";

const state = store({ rows: [] });

class BenchTable extends JodsElement {
  render() {
    const { rows } = state;
    return html`<table><tbody>${rows.map(
      (row) => html`<tr key=${row.id}><td>${row.id}</td><td>${row.label}</td></tr>`
    )}</tbody></table>`;
  }
}

define("x-bench", BenchTable);
document.body.append(document.createElement("x-bench"));

window.bench = {
  set(rows) { state.rows = rows; },
  updateAll() {
    const { rows } = state;
    for (let i = 0; i < rows.length; i++) rows[i].label += "!";
  },
  swap() {
    const { rows } = state;
    const tmp = rows[1];
    rows[1] = rows[998];
    rows[998] = tmp;
  },
  tickOne() {
    state.rows[500].label += "!";
  },
  removeOne() {
    state.rows.splice(500, 1);
  },
};
