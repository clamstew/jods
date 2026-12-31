import { LitElement, html } from "lit";
import { repeat } from "lit/directives/repeat.js";

class App extends LitElement {
  static properties = { rows: { state: true }, selected: { state: true } };
  constructor() {
    super();
    this.rows = [];
    this.selected = 0;
  }
  createRenderRoot() { return this; } // no shadow root, as in the others
  render() {
    // The tags end on the next line, so there is no space between them
    return html`<table><tbody>${repeat(this.rows, (row) => row.id, (row) => html`<tr class=${row.id === this.selected ? "on" : ""}
      ><td>${row.id}</td
      ><td>${row.label}</td
      ><td><button @click=${() => app.remove(row.id)}>x</button></td
    ></tr>`)}</tbody></table>`;
  }
}
customElements.define("x-app", App);

const el = document.querySelector("x-app");
const app = window.app = {
  set: (more) => { el.rows = more; },
  edit: (id) => { el.rows = el.rows.map((row) => (row.id === id ? { ...row, label: row.label + "!" } : row)); },
  tenth: () => { el.rows = el.rows.map((row, i) => (i % 10 ? row : { ...row, label: row.label + "!" })); },
  select: (id) => { el.selected = id; },
  swap: () => {
    const next = [...el.rows];
    [next[1], next[998]] = [next[998], next[1]];
    el.rows = next;
  },
  reverse: () => { el.rows = [...el.rows].reverse(); },
  remove: (id) => { el.rows = el.rows.filter((row) => row.id !== id); },
  add: (more) => { el.rows = [...el.rows, ...more]; },
};
