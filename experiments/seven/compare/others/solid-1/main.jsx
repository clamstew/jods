import { batch, createSelector, createSignal } from "solid-js";
import { render } from "solid-js/web";

const [rows, setRows] = createSignal([]);
const [selected, setSelected] = createSignal(0);
// Each label is a signal: then a new text changes only its own node
const live = (more) => more.map(({ id, label }) => {
  const [text, setText] = createSignal(label);
  return { id, text, setText };
});
const shout = (text) => text + "!";

const app = window.app = {
  set: (more) => { setRows(live(more)); },
  edit: (id) => { rows().find((row) => row.id === id).setText(shout); },
  tenth: () => batch(() => {
    for (let i = 0; i < rows().length; i += 10) rows()[i].setText(shout);
  }),
  select: (id) => { setSelected(id); },
  swap: () => {
    const next = [...rows()];
    [next[1], next[998]] = [next[998], next[1]];
    setRows(next);
  },
  reverse: () => { setRows([...rows()].reverse()); },
  remove: (id) => { setRows(rows().filter((row) => row.id !== id)); },
  add: (more) => { setRows([...rows(), ...live(more)]); },
};

const App = () => {
  const on = createSelector(selected); // only the two rows that change are drawn again
  return (
    <table><tbody>
      <For each={rows()}>
        {({ id, text }) => (
          <tr class={on(id) ? "on" : ""}>
            <td textContent={id} />
            <td textContent={text()} />
            <td><button onClick={() => app.remove(id)}>x</button></td>
          </tr>
        )}
      </For>
    </tbody></table>
  );
};
render(App, document.getElementById("app"));
