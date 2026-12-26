// 12 mistakes that agents make, each a small edit of a correct app: [file, old text, new text]. Chosen before the checker was written.
// `from`: where it was seen.
export const mistakes = [
  { n: 1, name: "render() returns a list without html around it", from: "#377", app: "orders", edits: [["main.ts", `  render() {
    return html\`
      <h2>Products</h2>`, `  render() {
    if (search.results) return search.results.map((product) => this.result(product));
    return html\`
      <h2>Products</h2>`]] },
  { n: 2, name: "typed text is only in the field until it is left", from: "RESULTS.md, 6 of 26 packing apps", app: "packing", edits: [["main.ts", `        .value=\${this.state.draft ?? item.name}
        @input=\${(event: Event) => (this.state.draft = value(event))}
        @blur=\${() => this.finish(item)}`, `        .value=\${item.name}
        @change=\${(event: Event) => (item.name = value(event))}`]] },
  { n: 3, name: "a batch stays open while someone types", from: "RESULTS.md, 8 of 26 packing apps", app: "packing", edits: [["main.ts", `import { html } from "jods/html";`, `import { html } from "jods/html";
import { beginBatch, commitBatch } from "jods/batch";`], ["main.ts", `        .value=\${this.state.draft ?? item.name}
        @input=\${(event: Event) => (this.state.draft = value(event))}
        @blur=\${() => this.finish(item)}`, `        .value=\${item.name}
        @focus=\${() => beginBatch(list)}
        @input=\${(event: Event) => (item.name = value(event))}
        @blur=\${() => commitBatch()}`]] },
  { n: 4, name: "a value is taken out of the store once, outside of render()", from: "FAQ, #210, #214", app: "orders", edits: [["main.ts", `class ProductSearch extends JodsElement {`, `const { running, failed } = search;

class ProductSearch extends JodsElement {`], ["main.ts", "${search.running && html", "${running && html"], ["main.ts", "${search.failed &&", "${failed &&"]] },
  { n: 5, name: "a computed value is not called", from: "RESULTS.md, FAQ", app: "orders", edits: [["main.ts", "?disabled=${!canSend()}", "?disabled=${!canSend}"]] },
  { n: 6, name: "a method is called remove()", from: "RESULTS.md, 4 of 9 builders", app: "packing", edits: [["main.ts", `  finish(item: Item) {`, `  remove() {
    if (this.item) remove(this.item.id);
  }

  finish(item: Item) {`], ["main.ts", "class ItemRow extends JodsElement {", "class ItemRow extends JodsElement<typeof ItemRow.props> {"], ["main.ts", `data-testid="remove" @click=\${() => remove(item.id)}`, `data-testid="remove" @click=\${() => this.remove()}`]] },
  { n: 7, name: "onclick= as in React, not @click=", from: "agents from memory, rule on-attribute of jods-mcp", app: "timers", edits: [["main.ts", `data-testid="remove" @click=\${`, `data-testid="remove" onclick=\${`]] },
  { n: 8, name: "the handler is called at once", from: "common in every library", app: "packing", edits: [["main.ts", `data-testid="up" @click=\${() => move(item.id, -1)}`, `data-testid="up" @click=\${move(item.id, -1)}`]] },
  { n: 9, name: "an object goes into an attribute, not a property", from: "#355, FAQ", app: "packing", edits: [["main.ts", "<item-row .item=${item}>", "<item-row item=${item}>"]] },
  { n: 10, name: "a prop that the component does not have", from: "a rename that missed one place", app: "orders", edits: [["main.ts", "<basket-line .line=${line}>", "<basket-line .item=${line}>"]] },
  { n: 11, name: "a list without key", from: "FAQ: rows get mixed up", app: "packing", edits: [["main.ts", "<li key=${item.id} data-testid", "<li data-testid"]] },
  { n: 12, name: "a tag that no component has", from: "a rename that missed one place", app: "orders", edits: [["main.ts", `          \${order.lines.map(
            (line) => html\`<li key=\${line.id} data-testid="line">
              <basket-line .line=\${line}></basket-line>`, `          \${order.lines.map(
            (line) => html\`<li key=\${line.id} data-testid="line">
              <order-line .line=\${line}></order-line>`]] },
];
