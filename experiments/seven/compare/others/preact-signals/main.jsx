import { render } from "preact";
import { batch, signal, useComputed } from "@preact/signals";
import { For } from "@preact/signals/utils";

const rows = signal([]), selected = signal(0);
// Each label is a signal, and goes into the page as it is: then a new text changes only its own node
const live = (more) => more.map(({ id, label }) => ({ id, label: signal(label) }));

const Row = ({ row }) => {
  const on = useComputed(() => (row.id === selected.value ? "on" : ""));
  return (
    <tr class={on}>
      <td>{row.id}</td>
      <td>{row.label}</td>
      <td><button onClick={() => app.remove(row.id)}>x</button></td>
    </tr>
  );
};
const App = () => <table><tbody><For each={rows} getKey={(row) => row.id}>{(row) => <Row row={row} />}</For></tbody></table>;
render(<App />, document.getElementById("app"));

const app = window.app = {
  set: (more) => { rows.value = live(more); },
  edit: (id) => { rows.value.find((row) => row.id === id).label.value += "!"; },
  tenth: () => batch(() => {
    for (let i = 0; i < rows.value.length; i += 10) rows.value[i].label.value += "!";
  }),
  select: (id) => { selected.value = id; },
  swap: () => {
    const next = [...rows.value];
    [next[1], next[998]] = [next[998], next[1]];
    rows.value = next;
  },
  reverse: () => { rows.value = [...rows.value].reverse(); },
  remove: (id) => { rows.value = rows.value.filter((row) => row.id !== id); },
  add: (more) => { rows.value = [...rows.value, ...live(more)]; },
};
