import { c } from "atomico";
import { jsx, jsxs } from "atomico/jsx-runtime";

function BenchTable({ rows }) {
  return jsx("host", {
    children: jsx("table", {
      children: jsx("tbody", {
        children: rows.map((row) =>
          jsxs(
            "tr",
            {
              children: [
                jsx("td", { children: String(row.id) }),
                jsx("td", { children: row.label }),
              ],
            },
            row.id
          )
        ),
      }),
    }),
  });
}

const BenchEl = c(BenchTable, {
  props: {
    rows: { type: Array, value: () => [] },
  },
});

customElements.define("x-bench", BenchEl);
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
