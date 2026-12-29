import { define, html } from "hybrids";

define({
  tag: "x-bench",
  rows: { value: [] },
  render: {
    shadowRoot: false,
    value: ({ rows }) => html`<table><tbody>${rows.map(
      (row) => html`<tr><td>${row.id}</td><td>${row.label}</td></tr>`.key(row.id)
    )}</tbody></table>`,
  },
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
};
