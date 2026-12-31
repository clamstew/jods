import { memo, useState } from "react";
import { createRoot } from "react-dom/client";

let setRows, setSelected;
const app = window.app = {
  set: (more) => { setRows(more); },
  edit: (id) => { setRows((rows) => rows.map((row) => (row.id === id ? { ...row, label: row.label + "!" } : row))); },
  tenth: () => { setRows((rows) => rows.map((row, i) => (i % 10 ? row : { ...row, label: row.label + "!" }))); },
  select: (id) => { setSelected(id); },
  swap: () => setRows((rows) => {
    const next = [...rows];
    [next[1], next[998]] = [next[998], next[1]];
    return next;
  }),
  reverse: () => { setRows((rows) => [...rows].reverse()); },
  remove: (id) => { setRows((rows) => rows.filter((row) => row.id !== id)); },
  add: (more) => { setRows((rows) => [...rows, ...more]); },
};

// memo: a row is drawn again only if one of its props is another one
const Row = memo(({ row, on }) => (
  <tr className={on ? "on" : ""}>
    <td>{row.id}</td>
    <td>{row.label}</td>
    <td><button onClick={() => app.remove(row.id)}>x</button></td>
  </tr>
));
function App() {
  const [rows, set] = useState([]);
  const [selected, select] = useState(0);
  setRows = set;
  setSelected = select;
  return <table><tbody>{rows.map((row) => <Row key={row.id} row={row} on={row.id === selected} />)}</tbody></table>;
}
createRoot(document.getElementById("app")).render(<App />);
