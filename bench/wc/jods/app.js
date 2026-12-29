import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const todos = store({
  items: [],
  filter: "all",
  nextId: 1,
});

function remaining() {
  return todos.items.filter((t) => !t.done).length;
}

function visible() {
  if (todos.filter === "active") {
    return todos.items.filter((t) => !t.done);
  }
  if (todos.filter === "completed") {
    return todos.items.filter((t) => t.done);
  }
  return todos.items;
}

function addTodo(text) {
  const value = text.trim();
  if (!value) return;
  todos.items.push({ id: todos.nextId++, text: value, done: false });
}

function toggleTodo(id) {
  const item = todos.items.find((t) => t.id === id);
  if (item) item.done = !item.done;
}

function removeTodo(id) {
  todos.items = todos.items.filter((t) => t.id !== id);
}

class TodoApp extends JodsElement {
  render() {
    return html`
      <form
        @submit=${(e) => {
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
        <button @click=${() => (todos.filter = "all")}>All</button>
        <button @click=${() => (todos.filter = "active")}>Active</button>
        <button @click=${() => (todos.filter = "completed")}>Completed</button>
      </div>
      <ul>
        ${visible().map(
          (t) => html`
            <li>
              <label>
                <input
                  type="checkbox"
                  .checked=${t.done}
                  @change=${() => toggleTodo(t.id)}
                />
                ${t.text}
              </label>
              <button @click=${() => removeTodo(t.id)}>Remove</button>
            </li>
          `,
        )}
      </ul>
      <p>${remaining()} left</p>
    `;
  }
}

class TodoCount extends JodsElement {
  render() {
    return html`<span>${remaining()} left</span>`;
  }
}

TodoApp.define("todo-app");
TodoCount.define("todo-count");
