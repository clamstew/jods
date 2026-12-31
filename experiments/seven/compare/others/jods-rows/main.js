import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const table = store({ rows: [], selected: 0 });
const place = (id) => table.rows.findIndex((row) => row.id === id);

class Row extends JodsElement {
  static props = { row: null };
  render({ row }) {
    return html`<td>${row.id}</td
      ><td>${row.label}</td
      ><td><button @click=${() => app.remove(row.id)}>x</button></td>`;
  }
}
Row.define("x-row");

class App extends JodsElement {
  render() {
    const { rows, selected } = table;
    return html`<x-table><x-body>${rows.map((row) => html`<x-row key=${row.id} class=${row.id === selected ? "on" : ""} .row=${row}></x-row>`)}</x-body></x-table>`;
  }
}
App.define("x-app");

const app = window.app = {
  set: (more) => { table.rows = more; },
  edit: (id) => { table.rows[place(id)].label += "!"; },
  tenth: () => {
    for (let i = 0; i < table.rows.length; i += 10) table.rows[i].label += "!";
  },
  select: (id) => { table.selected = id; },
  swap: () => {
    const { rows } = table;
    [rows[1], rows[998]] = [rows[998], rows[1]];
  },
  reverse: () => { table.rows.reverse(); },
  remove: (id) => { table.rows.splice(place(id), 1); },
  add: (more) => { table.rows.push(...more); },
};
