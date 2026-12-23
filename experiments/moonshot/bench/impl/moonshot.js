import { store, batch, settled } from "../../src/core.ts";
import { html, each, mount } from "../../src/html.ts";
import { build } from "./data.js";

const s = store({ rows: [] });
window.impl = {
  name: "moonshot",
  mount(el) {
    mount(el, () => html`<table><tbody>${each(s.rows, (r) => html`
      <tr>
        <td class="id">${r.id}</td>
        <td><a @click=${() => (r.label += " !")}>${r.label}</a></td>
        <td><button @click=${() => s.rows.splice(s.rows.indexOf(r), 1)}>x</button></td>
      </tr>`)}</tbody></table>`);
  },
  create(n) { s.rows = build(n); },
  edit(i) { s.rows[i].label += " !"; },
  swap(i, j) { batch(() => { const a = s.rows[i]; s.rows[i] = s.rows[j]; s.rows[j] = a; }); },
  remove(i) { s.rows.splice(i, 1); },
  clear() { s.rows = []; },
  flush: settled,
};
