import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const todos = store({ items: [], filter: "all", nextId: 1 });

const remaining = () => todos.items.filter((item) => !item.done).length;

const visible = () =>
  todos.items.filter(
    (item) => todos.filter === "all" || item.done === (todos.filter === "done"),
  );

function add(event) {
  event.preventDefault();
  const input = event.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  todos.items.push({ id: todos.nextId++, text, done: false });
  input.value = "";
}

function remove(id) {
  todos.items = todos.items.filter((i) => i.id !== id);
}

class TodoApp extends JodsElement {
  render() {
    return html`
      <form @submit=${add}>
        <input name="text" />
        <button>Add</button>
      </form>
      <nav>
        ${["all", "active", "done"].map(
          (filter) => html`
            <button @click=${() => (todos.filter = filter)}>${filter}</button>
          `,
        )}
      </nav>
      <ul>
        ${visible().map(
          (item) => html`
            <li key=${item.id}>
              <input
                type="checkbox"
                .checked=${item.done}
                @change=${() => (item.done = !item.done)}
              />
              <span>${item.text}</span>
              <button @click=${() => remove(item.id)}>Remove</button>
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
