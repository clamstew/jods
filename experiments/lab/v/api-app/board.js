import { app, html } from "lib";
let first; // lab
app("task-board", () => first, (s) => {
  const { selected, filter } = s;
  const total = s.rows.reduce((sum, row) => sum + row.n, 0);
  const shown = s.rows.filter((row) => filter === "all" || (filter === "done") === row.done);
  return html`<h1 class="t ${filter}">${s.title}: ${total}</h1><ul>${shown.map((row, i) => html`<li key=${row.id} class=${row.id === selected ? "on" : ""} ?hidden=${row.n > 90}>
    <i @click=${() => { row.done = !row.done; }}>${i}</i>${row.done ? html`<s>${row.label}</s>` : row.label}
    <em>${i && shown[i - 1].n === row.n ? "same" : ""}</em>
    ${row.tags.map((tag) => html`<b>${tag.name}</b>`)}${row.note}<input .value=${row.label}></li>`)}</ul><p>${s.rows.length} ${s.meta.info && s.meta.info.text}</p>`;
});
window.board = { start(root, data) { first = data; const el = document.createElement("task-board"); root.append(el); const s = el.state; return { run: (op) => op(s), json: () => JSON.stringify(s) }; } }; // lab
