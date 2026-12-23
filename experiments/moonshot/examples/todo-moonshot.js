// The same todo list on the moonshot core. Same markup, same behaviour.
import { store, computed, html, each, JodsElement } from "../src/index.ts";

export const todos = store({
  items: [{ id: 1, text: "Try jods", done: false }],
  draft: "",
  nextId: 2,
  left: computed((s) => s.items.filter((item) => !item.done).length),
});

class TodoList extends JodsElement {
  render() {
    return html`
      <form
        @submit=${(e) => {
          e.preventDefault();
          const text = todos.draft.trim();
          if (!text) return;
          todos.items.push({ id: todos.nextId++, text, done: false });
          todos.draft = "";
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
      <ul>
        ${each(
          todos.items,
          (item) => html`
            <li data-id=${item.id} class=${item.done ? "done" : ""}>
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
                  if (i > 0) todos.items.splice(i - 1, 2, item, todos.items[i - 1]);
                }}
              >
                Up
              </button>
              <button
                type="button"
                @click=${() => {
                  todos.items.splice(todos.items.indexOf(item), 1);
                }}
              >
                Delete
              </button>
            </li>
          `
        )}
      </ul>
    `;
  }
}
TodoList.define("x-todo-list");
