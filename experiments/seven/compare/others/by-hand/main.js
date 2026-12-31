// No library: every change writes exactly what it has to
const app = document.getElementById("app"), template = document.createElement("template");
app.innerHTML = "<table><tbody></tbody></table>";
template.innerHTML = "<tr><td> </td><td> </td><td><button>x</button></td></tr>";
const body = app.querySelector("tbody"), first = template.content.firstChild;
let rows = new Map(), on; // rows: the <tr> of each id. on: the selected one

const make = ({ id, label }) => {
  const tr = first.cloneNode(true), td = tr.firstChild;
  td.firstChild.data = id;
  td.nextSibling.firstChild.data = label;
  tr.row = id;
  rows.set(id, tr);
  return tr;
};
const change = (tr) => { tr.children[1].firstChild.data += "!"; };
body.addEventListener("click", (e) => {
  if (e.target.localName === "button") window.app.remove(e.target.closest("tr").row);
});

window.app = {
  set: (more) => {
    rows = new Map();
    on = undefined;
    body.replaceChildren(...more.map(make));
  },
  edit: (id) => change(rows.get(id)),
  tenth: () => {
    for (let i = 0, tr; (tr = body.rows[i]); i += 10) change(tr);
  },
  select: (id) => {
    if (on) on.className = "";
    on = rows.get(id);
    if (on) on.className = "on";
  },
  swap: () => {
    const a = body.rows[1], b = body.rows[998], after = b.nextSibling;
    a.before(b);
    body.insertBefore(a, after);
  },
  reverse: () => body.append(...[...body.rows].reverse()),
  remove: (id) => {
    rows.get(id).remove();
    rows.delete(id);
  },
  add: (more) => body.append(...more.map(make)),
};
