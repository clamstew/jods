// A third set, written after the checker. The checker was not changed between writing this and the first run (see REPORT.md for that result).
export const mistakes = [
  { n: 1, name: "style={{...}} as in React", app: "orders", edits: [["main.ts", '<strong data-testid="line-warning">', '<strong style=${{ color: "red" }} data-testid="line-warning">']] },
  { n: 2, name: "@clik", app: "orders", edits: [["main.ts", '@click=${() => addToBasket(product)}', '@clik=${() => addToBasket(product)}']] },
  { n: 3, name: "html from jods/element", app: "orders", edits: [["main.ts", 'import { JodsElement } from "jods/element";\nimport { html } from "jods/html";', 'import { JodsElement, html } from "jods/element";']] },
  { n: 4, name: "className= as in React", app: "timers", edits: [["main.ts", '<strong data-testid="done">', '<strong className="done" data-testid="done">']] },
  { n: 5, name: "the index is the key", app: "packing", edits: [["main.ts", "(item) => html`<li key=${item.id}", "(item, index) => html`<li key=${index}"]] },
  { n: 6, name: "a module variable instead of a store", app: "packing", edits: [["main.ts", 'const page = store({ text: "" });', 'const page = { text: "" };']] },
  { n: 7, name: "<basket-line /> does not close", app: "orders", edits: [["main.ts", "<basket-line .line=${line}></basket-line>\n", "<basket-line .line=${line} /><span>x</span>\n"]] },
  { n: 8, name: "a method without its this", app: "packing", edits: [["main.ts", "@submit=${() => this.submit()}", "@submit=${this.submit}"]] },
  { n: 9, name: "the key is on an inner element", app: "packing", edits: [["main.ts", '<li key=${item.id} data-testid="item">\n            <item-row .item', '<li data-testid="item">\n            <item-row key=${item.id} .item']] },
  { n: 10, name: "sort() of the store in render()", app: "packing", edits: [["main.ts", "${list.items.map(", "${list.items.sort((a, b) => a.name.localeCompare(b.name)).map("]] },
  { n: 11, name: "@onchange", app: "packing", edits: [["main.ts", "@change=${() => (item.packed", "@onchange=${() => (item.packed"]] },
  { n: 12, name: "define() is forgotten", app: "orders", edits: [["main.ts", 'BasketLine.define("basket-line");\n', ""]] },
];
