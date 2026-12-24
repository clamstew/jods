import { store, html, mount, change, keep } from "lib";
const s = store({ rows: [], selected: 0 });
mount(document.body, ({ rows, selected }) => html`<table>${rows.map((row) => keep(row, [row.id === selected], () => html`<tr key=${row.id} class=${row.id === selected ? "on" : ""}>
      <td>${row.id}</td><td>${row.label}</td><td><button @click=${() => app.remove(row.id)}>x</button></td></tr>`))}</table>`, s);
const app = (window.app = {
  set: (rows) => change(s, (d) => { d.rows = rows; }),
  edit: (id) => change(s, (d) => { d.rows.find((row) => row.id === id).label += "!"; }),
  tenth: () => change(s, (d) => { for (let i = 0; i < d.rows.length; i += 10) d.rows[i].label += "!"; }),
  select: (id) => change(s, (d) => { d.selected = id; }),
  swap: () => change(s, ({ rows }) => { const one = rows[1]; rows[1] = rows[998]; rows[998] = one; }),
  remove: (id) => change(s, (d) => { d.rows.splice(d.rows.findIndex((row) => row.id === id), 1); }),
  add: (rows) => change(s, (d) => { d.rows.push(...rows); }),
  reverse: () => change(s, (d) => { d.rows.reverse(); }),
});
