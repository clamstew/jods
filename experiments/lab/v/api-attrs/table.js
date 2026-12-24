// made from table.html
import { start } from "lib";
document.body.innerHTML = "<table x-state=\"{ rows: [], selected: 0 }\"><tbody><tr x-for=\"row of rows\" :key=\"row.id\" :class=\"row.id === selected ? 'on' : ''\">\n  <td x-text=\"row.id\"></td><td x-text=\"row.label\"></td><td><button @click=\"rows.splice(rows.findIndex((r) => r.id === row.id), 1)\">x</button></td></tr></tbody></table>\n";
const s = start(document.querySelector("table"));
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
