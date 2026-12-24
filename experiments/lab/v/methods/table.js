import { store, html, mount } from "lib";
class Table {
  rows = []; selected = 0;
  set(rows) { this.rows = rows; }
  edit(id) { this.rows.find((row) => row.id === id).label += "!"; }
  tenth() { for (let i = 0; i < this.rows.length; i += 10) this.rows[i].label += "!"; }
  select(id) { this.selected = id; }
  swap() { const { rows } = this; const one = rows[1]; rows[1] = rows[998]; rows[998] = one; }
  remove(id) { this.rows.splice(this.rows.findIndex((row) => row.id === id), 1); }
  add(rows) { this.rows.push(...rows); }
  reverse() { this.rows.reverse(); }
}
const app = (window.app = store(new Table()));
mount(document.body, () => {
  const { rows, selected } = app;
  return html`<table>${rows.map((row) => html`<tr key=${row.id} class=${row.id === selected ? "on" : ""}>
      <td>${row.id}</td><td>${row.label}</td><td><button @click=${() => app.remove(row.id)}>x</button></td></tr>`)}</table>`;
});
