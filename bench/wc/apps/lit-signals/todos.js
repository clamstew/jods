import { LitElement, html } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { SignalWatcher, computed, signal } from "@lit-labs/signals";

const todos = signal([]);
const filter = signal("all");
const left = computed(() => todos.get().filter((todo) => !todo.done).length);

class TodoCount extends SignalWatcher(LitElement) {
  render() {
    return html`<b>${left.get()} left</b>`;
  }
}
customElements.define("todo-count", TodoCount);

function add(event) {
  event.preventDefault();
  const field = event.target.elements.text;
  const text = field.value.trim();
  if (text) todos.set([...todos.get(), { id: crypto.randomUUID(), text, done: false }]);
  field.value = "";
}
const flip = (todo) => ({ ...todo, done: !todo.done });
const toggle = (id) => todos.set(todos.get().map((todo) => (todo.id === id ? flip(todo) : todo)));
const remove = (id) => todos.set(todos.get().filter((todo) => todo.id !== id));

class TodoApp extends SignalWatcher(LitElement) {
  render() {
    const now = filter.get();
    const shown = todos.get().filter((todo) => now === "all" || todo.done === (now === "done"));
    return html`
      <form @submit=${add}><input name="text" /><button>Add</button></form>
      <nav>
        ${["all", "active", "done"].map(
          (name) => html`<button class=${name === now ? "on" : ""} @click=${() => filter.set(name)}>${name}</button>`
        )}
      </nav>
      <ul>
        ${repeat(
          shown,
          (todo) => todo.id,
          (todo) => html`<li class=${todo.done ? "done" : ""}>
            <input type="checkbox" .checked=${todo.done} @change=${() => toggle(todo.id)} />
            <span>${todo.text}</span>
            <button @click=${() => remove(todo.id)}>×</button>
          </li>`
        )}
      </ul>
    `;
  }
}
customElements.define("todo-app", TodoApp);

export const load = (rows) => todos.set(rows);
export const toggleAll = () => todos.set(todos.get().map(flip));
