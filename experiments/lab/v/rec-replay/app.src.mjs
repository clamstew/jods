// A small app with a bug: removing the selected row leaves `selected` behind, and "rename" then finds no row.
import { store, json } from "jods"; import { html } from "jods/html"; import { JodsElement, define } from "jods/element"; export { json };
define("todo-app", class extends JodsElement { render() { return this.draw(); } });
const mount = (root, render) => { const el = document.createElement("todo-app"); el.draw = render; root.append(el); };
export const start = (root, first) => {
  const s = store(first);
  mount(root, () => html`<input name="text" .value=${s.text} @input=${(e) => { s.text = e.target.value; }}><button id="add" @click=${() => { s.rows.push({ id: s.next++, label: s.text }); s.text = ""; }}>Add</button>
    <button id="rename" @click=${() => { if (s.selected) s.rows.find((r) => r.id === s.selected).label = s.text; }}>Rename</button><p>${s.note}</p>
    <ul>${s.rows.map((r) => html`<li data-id=${r.id} class=${r.id === s.selected ? "on" : ""}><a @click=${() => { s.selected = r.id; }}>${r.label}</a><button @click=${() => { s.rows.splice(s.rows.findIndex((q) => q.id === r.id), 1); }}>x</button></li>`)}</ul>`);
  return s;
};
