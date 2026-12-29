import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";

const state = store({
  todos: [],
  filter: "all",
  get left() {
    return this.todos.filter((todo) => !todo.done).length;
  },
});

class TodoCount extends JodsElement {
  render() {
    return html`<b>${state.left} left</b>`;
  }
}
TodoCount.define("todo-count");

function add(event) {
  event.preventDefault();
  const field = event.target.elements.text;
  const text = field.value.trim();
  if (text) state.todos.push({ id: crypto.randomUUID(), text, done: false });
  field.value = "";
}

class TodoApp extends JodsElement {
  render() {
    const { todos, filter } = state;
    const shown = todos.filter((todo) => filter === "all" || todo.done === (filter === "done"));
    return html`
      <form @submit=${add}><input name="text" /><button>Add</button></form>
      <nav>
        ${["all", "active", "done"].map(
          (name) => html`<button class=${name === filter ? "on" : ""} @click=${() => (state.filter = name)}>${name}</button>`
        )}
      </nav>
      <ul>
        ${shown.map(
          (todo) => html`<li key=${todo.id} class=${todo.done ? "done" : ""}>
            <input type="checkbox" .checked=${todo.done} @change=${() => (todo.done = !todo.done)} />
            <span>${todo.text}</span>
            <button @click=${() => todos.splice(todos.indexOf(todo), 1)}>×</button>
          </li>`
        )}
      </ul>
    `;
  }
}
TodoApp.define("todo-app");

export const load = (todos) => (state.todos = todos);
export const toggleAll = () => state.todos.forEach((todo) => (todo.done = !todo.done));
