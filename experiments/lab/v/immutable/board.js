import { store, html, mount, change, keep } from "lib";
window.board = {
  start(root, first) {
    const s = store(first);
    mount(root, ({ title, rows, filter, selected, meta }) => {
      const total = rows.reduce((sum, row) => sum + row.n, 0);
      const shown = rows.filter((row) => filter === "all" || (filter === "done") === row.done);
      return html`<h1 class="t ${filter}">${title}: ${total}</h1><ul>${shown.map((row, i) => { const on = row.id === selected, same = i && shown[i - 1].n === row.n; return keep(row, [i, on, same], () => html`<li key=${row.id} class=${on ? "on" : ""} ?hidden=${row.n > 90}>
        <i @click=${() => change(s, (d) => { const r = d.rows.find((r) => r.id === row.id); r.done = !r.done; })}>${i}</i>${row.done ? html`<s>${row.label}</s>` : row.label}
        <em>${same ? "same" : ""}</em>
        ${row.tags.map((tag) => html`<b>${tag.name}</b>`)}${row.note}<input .value=${row.label}></li>`); })}</ul><p>${rows.length} ${meta.info && meta.info.text}</p>`;
    }, s);
    return { run: (op) => change(s, op), json: () => { let j; change(s, (d) => { j = JSON.stringify(d); }); return j; } };
  },
};
