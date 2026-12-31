import { createSignal, createStore } from "solid-js";
import { render } from "@solidjs/web";

const [rows, setRows] = createSignal([]);
// The selected row is a key in a store: then only the two rows that change are drawn again
const [on, setOn] = createStore({});
let selected;
// Each label is a signal: then a new text changes only its own node
const live = (more) => more.map(({ id, label }) => {
  const [text, setText] = createSignal(label);
  return { id, text, setText };
});
const shout = (text) => text + "!";

const app = window.app = {
  set: (more) => { setRows(live(more)); },
  edit: (id) => { rows().find((row) => row.id === id).setText(shout); },
  tenth: () => {
    for (let i = 0; i < rows().length; i += 10) rows()[i].setText(shout);
  },
  select: (id) => setOn((on) => {
    if (selected) delete on[selected];
    on[selected = id] = true;
  }),
  swap: () => {
    const next = [...rows()];
    [next[1], next[998]] = [next[998], next[1]];
    setRows(next);
  },
  reverse: () => { setRows([...rows()].reverse()); },
  remove: (id) => { setRows(rows().filter((row) => row.id !== id)); },
  add: (more) => { setRows([...rows(), ...live(more)]); },
};

const App = () => (
  <table><tbody>
    <For each={rows()}>
      {({ id, text }) => (
        <tr class={on[id] ? "on" : ""}>
          <td textContent={id} />
          <td textContent={text()} />
          <td><button onClick={() => app.remove(id)}>x</button></td>
        </tr>
      )}
    </For>
  </tbody></table>
);
render(App, document.getElementById("app"));
