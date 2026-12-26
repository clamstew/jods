import { draw, page } from "jods";

const table = { rows: [], selected: 0 };
const mark = (row) => (row.id === table.selected ? "on" : "");
const at = (id) => table.rows.findIndex((row) => row.id === id);

const app = (window.app = {
  set: (rows) => {
    table.rows = rows;
    draw();
  },
  edit: (id) => {
    table.rows[at(id)].label += "!";
    draw();
  },
  tenth: () => {
    for (let i = 0; i < table.rows.length; i += 10) table.rows[i].label += "!";
    draw();
  },
  select: (id) => {
    table.selected = id;
    draw();
  },
  swap: () => {
    const { rows } = table;
    [rows[1], rows[998]] = [rows[998], rows[1]];
    draw();
  },
  remove: (id) => {
    table.rows.splice(at(id), 1);
    draw();
  },
  add: (more) => {
    table.rows.push(...more);
    draw();
  },
  reverse: () => {
    table.rows.reverse();
    draw();
  },
});

page({ table, mark, app });
