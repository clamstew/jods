// The keyed todo list from docs/docs/guides/web-components.md ("TodoList with
// jods/html (recommended)") with its store, copied as it is in the 3.4 docs.
import { store, computed } from "jods";
import { batch } from "jods/batch";
import { JodsElement } from "jods/element";
import { html, render } from "jods/html";
import { reconcileList } from "jods/list";

export const todos = store({
  items: [{ id: 1, text: "Try jods", done: false }],
  draft: "",
  nextId: 2,
});
todos.left = computed(
  () => todos.items.filter((item) => !item.done).length
);

import { todos } from "./stores";

class TodoList extends JodsElement {
  build() {
    this.ul = document.createElement("ul");
  }
  render() {
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node) => {
        const li = node ?? document.createElement("li");
        render(
          li,
          html`
            <input
              type="checkbox"
              .checked=${item.done}
              @change=${() => {
                item.done = !item.done;
              }}
            />
            <input
              .value=${item.text}
              @input=${(e) => {
                item.text = e.target.value;
              }}
            />
            <button
              type="button"
              @click=${() => {
                const i = todos.items.indexOf(item);
                if (i > 0) {
                  const next = todos.items.slice();
                  [next[i - 1], next[i]] = [next[i], next[i - 1]];
                  todos.items = next;
                }
              }}
            >
              Up
            </button>
            <button
              type="button"
              @click=${() => {
                todos.items = todos.items.filter((row) => row.id !== item.id);
              }}
            >
              Delete
            </button>
          `
        );
        li.dataset.id = String(item.id);
        li.classList.toggle("done", item.done);
        return li;
      }
    );
    return html`
      <form
        @submit=${(e) => {
          e.preventDefault();
          const text = todos.draft.trim();
          if (!text) return;
          batch(todos, () => {
            todos.items.push({
              id: todos.nextId++,
              text,
              done: false,
            });
            todos.draft = "";
          });
        }}
      >
        <input
          .value=${todos.draft}
          @input=${(e) => {
            todos.draft = e.target.value;
          }}
        />
        <button type="submit">Add</button>
      </form>
      ${this.ul}
    `;
