import { LitElement, html } from "lit";
import { repeat } from "lit/directives/repeat.js";

// Lit leaves shared state to you: https://lit.dev/docs/composition/controllers/
const state = { todos: [], filter: "all" };
const changes = new EventTarget();
function set(part) {
  Object.assign(state, part);
  changes.dispatchEvent(new Event("change"));
}

class SharedState {
  constructor(host) {
    this.redraw = () => host.requestUpdate();
    host.addController(this);
  }
  hostConnected() {
    changes.addEventListener("change", this.redraw);
  }
  hostDisconnected() {
    changes.removeEventListener("change", this.redraw);
  }
}

class TodoCount extends LitElement {
  shared = new SharedState(this);

  render() {
    return html`<b>${state.todos.filter((todo) => !todo.done).length} left</b>`;
  }
}
customElements.define("todo-count", TodoCount);

function add(event) {
  event.preventDefault();
  const field = event.target.elements.text;
  const text = field.value.trim();
  if (text) set({ todos: [...state.todos, { id: crypto.randomUUID(), text, done: false }] });
  field.value = "";
}
const flip = (todo) => ({ ...todo, done: !todo.done });
const toggle = (id) => set({ todos: state.todos.map((todo) => (todo.id === id ? flip(todo) : todo)) });
const remove = (id) => set({ todos: state.todos.filter((todo) => todo.id !== id) });

class TodoApp extends LitElement {
  shared = new SharedState(this);

  render() {
    const { todos, filter } = state;
    const shown = todos.filter((todo) => filter === "all" || todo.done === (filter === "done"));
    return html`
      <form @submit=${add}><input name="text" /><button>Add</button></form>
      <nav>
        ${["all", "active", "done"].map(
          (name) => html`<button class=${name === filter ? "on" : ""} @click=${() => set({ filter: name })}>${name}</button>`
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

export const load = (todos) => set({ todos });
export const toggleAll = () => set({ todos: state.todos.map(flip) });
