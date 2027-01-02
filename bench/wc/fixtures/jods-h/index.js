import { store } from "jods";
import { JodsElement, define } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";

const state = store({ rows: [] });

class BenchTable extends JodsElement {
  connectedCallback() {
    this.tbody = h("tbody");
    this.append(h("table", null, this.tbody));
    super.connectedCallback();
  }
  render() {
    reconcileList(
      this.tbody,
      state.rows,
      (row) => row.id,
      (row, _i, tr) => {
        if (tr) {
          const text = tr.children[1].firstChild;
          if (text.data !== row.label) text.data = row.label;
          return tr;
        }
        return h("tr", null, h("td", null, String(row.id)), h("td", null, row.label));
      }
    );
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
