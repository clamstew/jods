import { Component, html } from "lib";
class TaskBoard extends Component {
  title = "";
  filter = "all";
  selected = 0;
  meta = {};
  rows = [];
  render({ title, filter, selected, meta, rows }) {
    const total = rows.reduce((sum, row) => sum + row.n, 0);
    const shown = rows.filter((row) => filter === "all" || (filter === "done") === row.done);
    return html`<h1 class="t ${filter}">${title}: ${total}</h1><ul>${shown.map((row, i) => html`<li key=${row.id} class=${row.id === selected ? "on" : ""} ?hidden=${row.n > 90}>
      <i @click=${() => { row.done = !row.done; }}>${i}</i>${row.done ? html`<s>${row.label}</s>` : row.label}
      <em>${i && shown[i - 1].n === row.n ? "same" : ""}</em>
      ${row.tags.map((tag) => html`<b>${tag.name}</b>`)}${row.note}<input .value=${row.label}></li>`)}</ul><p>${rows.length} ${meta.info && meta.info.text}</p>`;
  }
}
TaskBoard.define("task-board");
window.board = { start(root, first) { const el = Object.assign(document.createElement("task-board"), first); root.append(el); return { run: (op) => op(el), json: () => { const { title, filter, selected, meta, rows } = el; return JSON.stringify({ title, filter, selected, meta, rows }); } }; } }; // lab
