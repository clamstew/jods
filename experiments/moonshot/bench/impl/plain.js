// A plain array and the same template. No store: the app repaints by hand.
import { html, each, render } from "../../src/html.ts";
import { build } from "./data.js";

let rows = [];
let root;
const paint = () => render(root, html`<table><tbody>${each(rows, (r) => html`
      <tr>
        <td class="id">${r.id}</td>
        <td><a @click=${() => { r.label += " !"; paint(); }}>${r.label}</a></td>
        <td><button @click=${() => { rows.splice(rows.indexOf(r), 1); paint(); }}>x</button></td>
      </tr>`)}</tbody></table>`);
window.impl = {
  name: "plain array",
  mount(el) { root = el; paint(); },
  create(n) { rows = build(n); paint(); },
  edit(i) { rows[i].label += " !"; paint(); },
  swap(i, j) { const a = rows[i]; rows[i] = rows[j]; rows[j] = a; paint(); },
  remove(i) { rows.splice(i, 1); paint(); },
  clear() { rows = []; paint(); },
  flush: async () => {},
};
