import { store } from "JODS34/index.js";
import { html } from "JODS34/html.js";
import { JodsElement } from "JODS34/element.js";
import { batch } from "JODS34/batch.js";
import { build } from "./data.js";

// 3.4's html matches list rows by position (keyed rows need the separate,
// imperative jods/list helper), so this is the documented default.

const s = store({ rows: [] });
class App extends JodsElement {
  render() {
    return html`<table><tbody>${s.rows.map((r) => html`<tr>
        <td class="id">${r.id}</td>
        <td><a @click=${() => (r.label += " !")}>${r.label}</a></td>
        <td><button @click=${() => s.rows.splice(s.rows.indexOf(r), 1)}>x</button></td>
      </tr>`)}</tbody></table>`;
  }
}
customElements.define("x-app", App);
window.impl = {
  name: "jods 3.4",
  keyed: false,
  mount(el) { el.append(document.createElement("x-app")); },
  create(n) { s.rows = build(n); },
  edit(i) { s.rows[i].label += " !"; },
  swap(i, j) { batch(s, () => { const a = s.rows[i]; s.rows[i] = s.rows[j]; s.rows[j] = a; }); },
  remove(i) { s.rows.splice(i, 1); },
  clear() { s.rows = []; },
  flush: async () => { await null; await null; await null; },
};
