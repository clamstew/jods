import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
const s = store({ rows: [], selected: 0 });
class RowTable extends JodsElement {
  render() {
    const { rows, selected } = s;
    return html`<table>${rows.map((row) => html`<tr key=${row.id} class=${row.id === selected ? "on" : ""}>
      <td>${row.id}</td><td>${row.label}</td><td><button @click=${() => app.remove(row.id)}>x</button></td></tr>`)}</table>`;
  }
}
RowTable.define("row-table");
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
document.body.append(document.createElement("row-table")); // lab
