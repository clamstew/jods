import { Element, element } from "@lume/element";
import html from "solid-js/html";
import { createSignal } from "solid-js";

const [items, setItems] = createSignal([]);
const [filter, setFilter] = createSignal("all");
let nextId = 1;

function remaining() {
  return items().filter((t) => !t.done).length;
}

function visible() {
  const list = items();
  const f = filter();
  if (f === "active") return list.filter((t) => !t.done);
  if (f === "completed") return list.filter((t) => t.done);
  return list;
}

function addTodo(text) {
  const value = text.trim();
  if (!value) return;
  setItems([...items(), { id: nextId++, text: value, done: false }]);
}

function toggleTodo(id) {
  setItems(items().map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
}

function removeTodo(id) {
  setItems(items().filter((t) => t.id !== id));
}

export const TodoApp = element("todo-app")(
  class extends Element {
    template = () => html`
      <form
        onsubmit=${(e) => {
          e.preventDefault();
          const input = e.target.querySelector("input");
          addTodo(input.value);
          input.value = "";
        }}
      >
        <input name="text" placeholder="What needs doing?" />
        <button type="submit">Add</button>
      </form>
      <div>
        <button onclick=${() => setFilter("all")}>All</button>
        <button onclick=${() => setFilter("active")}>Active</button>
        <button onclick=${() => setFilter("completed")}>Completed</button>
      </div>
      <ul>
        ${() =>
          visible().map(
            (t) => html`
              <li>
                <label>
                  <input
                    type="checkbox"
                    checked=${t.done}
                    onchange=${() => toggleTodo(t.id)}
                  />
                  ${t.text}
                </label>
                <button onclick=${() => removeTodo(t.id)}>Remove</button>
              </li>
            `,
          )}
      </ul>
      <p>${() => remaining()} left</p>
    `;
  },
);

export const TodoCount = element("todo-count")(
  class extends Element {
    template = () => html` <span>${() => remaining()} left</span> `;
  },
);
