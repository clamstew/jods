import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const table = store({ rows: [], selected: 0 });
const place = (id) => table.rows.findIndex((row) => row.id === id);

class App extends JodsElement {
  render() {
    const { rows, selected } = table;
    // The tags end on the next line, so there is no space between them
    return html`<table><tbody>${rows.map((row) => html`<tr key=${row.id} class=${row.id === selected ? "on" : ""}
      ><td>${row.id}</td
      ><td>${row.label}</td
      ><td><button @click=${() => app.remove(row.id)}>x</button></td
    ></tr>`)}</tbody></table>`;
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
