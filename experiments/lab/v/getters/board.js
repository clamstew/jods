// The correctness app. It holds what usually goes stale: a destructured closure, filter before map,
// nested lists, a total, a row that reads its neighbour, attributes, events, two shapes of one row.
import { store, html, mount } from "lib";
window.board = {
  start(root, first) {
    const s = store({
      ...first,
      get total() { return this.rows.reduce((sum, row) => sum + row.n, 0); },
      get shown() { return this.rows.filter((row) => this.filter === "all" || (this.filter === "done") === row.done); },
    });
    mount(root, () => {
      const { selected, filter, total, shown } = s;
      return html`<h1 class="t ${filter}">${s.title}: ${total}</h1><ul>${shown.map((row, i) => html`<li key=${row.id} class=${row.id === selected ? "on" : ""} ?hidden=${row.n > 90}>
        <i @click=${() => { row.done = !row.done; }}>${i}</i>${row.done ? html`<s>${row.label}</s>` : row.label}
        <em>${i && shown[i - 1].n === row.n ? "same" : ""}</em>
        ${row.tags.map((tag) => html`<b>${tag.name}</b>`)}${row.note}<input .value=${row.label}></li>`)}</ul><p>${s.rows.length} ${s.meta.info && s.meta.info.text}</p>`;
    });
    return { run: (op) => op(s), json: () => JSON.stringify({ ...s, total: undefined, shown: undefined }) };
  },
};
