import { Component, html } from "lib";
class RowTable extends Component {
  rows = [];
  selected = 0;
  set(rows) { this.rows = rows; }
  edit(id) { this.rows.find((row) => row.id === id).label += "!"; }
  tenth() { for (let i = 0; i < this.rows.length; i += 10) this.rows[i].label += "!"; }
  select(id) { this.selected = id; }
  swap() { const { rows } = this; const one = rows[1]; rows[1] = rows[998]; rows[998] = one; }
  remove(id) {
    if (id === undefined) return super.remove(); // the element's own remove()
    this.rows.splice(this.rows.findIndex((row) => row.id === id), 1);
  }
  add(rows) { this.rows.push(...rows); }
  reverse() { this.rows.reverse(); }
  render({ rows, selected }) {
    return html`<table>${rows.map((row) => html`<tr key=${row.id} class=${row.id === selected ? "on" : ""}>
      <td>${row.id}</td><td>${row.label}</td><td><button @click=${() => this.remove(row.id)}>x</button></td></tr>`)}</table>`;
  }
}
RowTable.define("row-table");
window.app = document.body.appendChild(document.createElement("row-table")); // lab
