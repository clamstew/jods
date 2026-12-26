import { html, render } from "lit-html";
import { repeat } from "lit-html/directives/repeat.js";
let rows = [], selected = 0;
const view = () => html`<table>${repeat(rows, (row) => row.id, (row) => html`<tr class=${row.id === selected ? "on" : ""}>
  <td>${row.id}</td><td>${row.label}</td><td><button @click=${() => app.remove(row.id)}>x</button></td></tr>`)}</table>`;
let waits = false;
const draw = () => { if (!waits) { waits = true; queueMicrotask(() => { waits = false; render(view(), document.body); }); } };
const app = window.app = {
  set: (all) => { rows = all; draw(); },
  edit: (id) => { rows.find((row) => row.id === id).label += "!"; draw(); },
  tenth: () => { for (let i = 0; i < rows.length; i += 10) rows[i].label += "!"; draw(); },
  select: (id) => { selected = id; draw(); },
  swap: () => { [rows[1], rows[998]] = [rows[998], rows[1]]; draw(); },
  remove: (id) => { rows.splice(rows.findIndex((row) => row.id === id), 1); draw(); },
  add: (more) => { rows.push(...more); draw(); },
  reverse: () => { rows.reverse(); draw(); },
};
