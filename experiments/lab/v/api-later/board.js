// The correctness app. It holds what usually goes stale: a destructured closure, filter before map,
// nested lists, a total, a row that reads its neighbour, attributes, events, two shapes of one row.
import { store, html, later, JodsElement, define } from "lib";
let n = 0;
const mount = (root, render) => { const name = "x-app" + n++; define(name, class extends JodsElement { render() { return render(); } }); root.append(document.createElement(name)); };
window.board = {
  start(root, first) {
    const page = store({ data: null }); later(page, "data", Promise.resolve(first));
    mount(root, () => {
      const { waiting, error, value: s } = page.data;
      if (waiting) return html`<p>Loading</p>`;
      if (error) return html`<p>${error.message}</p>`;
      const { selected, filter } = s;
      const total = s.rows.reduce((sum, row) => sum + row.n, 0);
      const shown = s.rows.filter((row) => filter === "all" || (filter === "done") === row.done);
      return html`<h1 class="t ${filter}">${s.title}: ${total}</h1><ul>${shown.map((row, i) => html`<li key=${row.id} class=${row.id === selected ? "on" : ""} ?hidden=${row.n > 90}>
        <i @click=${() => { row.done = !row.done; }}>${i}</i>${row.done ? html`<s>${row.label}</s>` : row.label}
        <em>${i && shown[i - 1].n === row.n ? "same" : ""}</em>
        ${row.tags.map((tag) => html`<b>${tag.name}</b>`)}${row.note}<input .value=${row.label}></li>`)}</ul><p>${s.rows.length} ${s.meta.info && s.meta.info.text}</p>`;
    });
    return { run: (op) => op(page.data.value), json: () => JSON.stringify(page.data.value) };
  },
};
