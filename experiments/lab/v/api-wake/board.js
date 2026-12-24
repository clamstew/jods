// The correctness app. It holds what usually goes stale: a destructured closure, filter before map,
// nested lists, a total, a row that reads its neighbour, attributes, events, two shapes of one row.
import { store, html, wake } from "lib"; import { toString } from "./server.js";
window.board = {
  start(root, first) {
    const s = store(first);
    const draw = () => {
      const { selected, filter } = s;
      const total = s.rows.reduce((sum, row) => sum + row.n, 0);
      const shown = s.rows.filter((row) => filter === "all" || (filter === "done") === row.done);
      return html`<h1 class="t ${filter}">${s.title}: ${total}</h1><ul>${shown.map((row, i) => html`<li key=${row.id} class=${row.id === selected ? "on" : ""} ?hidden=${row.n > 90}>
        <i @click=${() => { row.done = !row.done; }}>${i}</i>${row.done ? html`<s>${row.label}</s>` : row.label}
        <em>${i && shown[i - 1].n === row.n ? "same" : ""}</em>
        ${row.tags.map((tag) => html`<b>${tag.name}</b>`)}${row.note}<input .value=${row.label}></li>`)}</ul><p>${s.rows.length} ${s.meta.info && s.meta.info.text}</p>`;
    };
    root.innerHTML = "<!--[-->" + toString(draw()) + "<!--]-->"; // the page as the server sends it
    const all = () => { const out = [], walk = document.createTreeWalker(root); while (walk.nextNode()) if (walk.currentNode.data !== "," && walk.currentNode.data !== "") out.push(walk.currentNode); return out; };
    const before = all(); wake(root, draw); const after = all(); window.woken = (window.woken || 0) + 1;
    if (before.length !== after.length || before.some((node, i) => node !== after[i])) throw new Error("waking up made new nodes");
    return { run: (op) => op(s), json: () => JSON.stringify(s) };
  },
};
