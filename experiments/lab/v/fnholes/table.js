// The benchmark table, for every variant with the everyday API: store, html, mount, each.
import { store, html, mount, each } from "lib";
const s = store({ rows: [], selected: 0 });
mount(document.body, () => html`<table>${each(() => s.rows, (row) => row.id, (row) => html`<tr class=${() => (row().id === s.selected ? "on" : "")}>
      <td>${() => row().id}</td><td>${() => row().label}</td><td><button @click=${() => app.remove(row().id)}>x</button></td></tr>`)}</table>`);
const app = (window.app = {
  set: (rows) => { s.rows = rows; },
  edit: (id) => { s.rows.find((row) => row.id === id).label += "!"; },
  tenth: () => { for (let i = 0; i < s.rows.length; i += 10) s.rows[i].label += "!"; },
  select: (id) => { s.selected = id; },
  swap: () => { const { rows } = s; const one = rows[1]; rows[1] = rows[998]; rows[998] = one; },
  remove: (id) => { s.rows.splice(s.rows.findIndex((row) => row.id === id), 1); },
  add: (rows) => { s.rows.push(...rows); },
  reverse: () => { s.rows.reverse(); },
});
