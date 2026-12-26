import { mount, remove, state } from "back";

type Row = { id: number; label: string };
const table = state({ rows: [] as Row[], selected: 0 });

mount(document.body, () => (
  <table>
    {table.rows.map((row) => (
      <tr key={row.id} class={row.id === table.selected ? "on" : ""}>
        <td>{row.id}</td>
        <td>{row.label}</td>
        <td>
          <button onClick={() => remove(table.rows, row)}>x</button>
        </td>
      </tr>
    ))}
  </table>
));

const find = (id: number) => table.rows.find((row) => row.id === id)!;
Object.assign(window, {
  app: {
    set: (rows: Row[]) => (table.rows = rows),
    edit: (id: number) => (find(id).label += "!"),
    tenth() {
      for (let i = 0; i < table.rows.length; i += 10) table.rows[i].label += "!";
    },
    select: (id: number) => (table.selected = id),
    swap() {
      const { rows } = table;
      [rows[1], rows[998]] = [rows[998], rows[1]];
    },
    remove: (id: number) => remove(table.rows, find(id)),
    add: (rows: Row[]) => table.rows.push(...rows),
    reverse: () => table.rows.reverse(),
  },
});
