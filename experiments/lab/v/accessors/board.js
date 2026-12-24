// The correctness app. It holds what usually goes stale: a destructured closure, filter before map,
// nested lists, a total, a row that reads its neighbour, attributes, events, two shapes of one row.
import { store, html, mount } from "lib";
// Every key must be declared, and `delete` is written as `= undefined`. This Proxy is only for the test: it rewrites the plain programs that way.
// `RAW` runs the programs as they are.
const row = (r) => ({ ...r, note: r.note }), whole = (v) => v && typeof v === "object" && "tags" in v ? row(v) : Array.isArray(v) ? v.map(whole) : v;
const real = new WeakMap(), fix = (o) => {
  if (!o || typeof o !== "object") return o;
  const p = new Proxy(Array.isArray(o) ? o : {}, {
    get: (_, k, __, t = o) => Array.isArray(t) && (k === "push" || k === "unshift" || k === "splice") ? (...a) => t[k](...a.map(whole)) : Array.isArray(t) && typeof t[k] === "function" ? t[k].bind(t) : fix(t[k]),
    set: (_, k, v, __, t = o) => { t[k] = whole(real.get(v) || v); return true; },
    deleteProperty: (_, k) => { o[k] = undefined; return true; },
  });
  real.set(p, o); return p;
};
window.board = {
  start(root, first) {
    const s = store({ ...first, rows: first.rows.map(row), meta: { info: undefined } });
    mount(root, () => {
      const { selected, filter } = s;
      const total = s.rows.reduce((sum, row) => sum + row.n, 0);
      const shown = s.rows.filter((row) => filter === "all" || (filter === "done") === row.done);
      return html`<h1 class="t ${filter}">${s.title}: ${total}</h1><ul>${shown.map((row, i) => html`<li key=${row.id} class=${row.id === selected ? "on" : ""} ?hidden=${row.n > 90}>
        <i @click=${() => { row.done = !row.done; }}>${i}</i>${row.done ? html`<s>${row.label}</s>` : row.label}
        <em>${i && shown[i - 1].n === row.n ? "same" : ""}</em>
        ${row.tags.map((tag) => html`<b>${tag.name}</b>`)}${row.note}<input .value=${row.label}></li>`)}</ul><p>${s.rows.length} ${s.meta.info && s.meta.info.text}</p>`;
    });
    return { run: (op) => op(window.RAW ? s : fix(s)), json: () => JSON.stringify(s) };
  },
};
