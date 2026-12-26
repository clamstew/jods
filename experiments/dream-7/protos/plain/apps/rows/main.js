import { draw, html, show } from "plain";
let rows = [], selected = 0;
show(document.body, () => html`<table>${rows.map((row) => html`<tr key=${row.id} class=${row.id === selected ? "on" : ""}>
  <td>${row.id}</td><td>${row.label}</td><td><button @click=${() => app.remove(row.id)}>x</button></td></tr>`)}</table>`);
// The yardstick calls these from outside and wants the new page at once, so each ends with draw().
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
