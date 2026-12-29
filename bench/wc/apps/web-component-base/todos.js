import { WebComponent, html } from "web-component-base";

// Web Component Base leaves shared state to you
const state = { todos: [], filter: "all" };
const elements = new Set();
function set(part) {
  Object.assign(state, part);
  elements.forEach((element) => element.render());
}

class SharedElement extends WebComponent {
  onInit() {
    elements.add(this);
  }
  onDestroy() {
    elements.delete(this);
  }
}

class TodoCount extends SharedElement {
  get template() {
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
function toggle(event, id) {
  // Lists have no keys here: a row can get another todo. So the box goes back, and the template sets it
  event.target.checked = !event.target.checked;
  set({ todos: state.todos.map((todo) => (todo.id === id ? flip(todo) : todo)) });
}
const remove = (id) => set({ todos: state.todos.filter((todo) => todo.id !== id) });

class TodoApp extends SharedElement {
  get template() {
    const { todos, filter } = state;
    const shown = todos.filter((todo) => filter === "all" || todo.done === (filter === "done"));
    return html`
      <form onSubmit=${add}><input name="text" /><button>Add</button></form>
      <nav>
        ${["all", "active", "done"].map(
          (name) => html`<button class=${name === filter ? "on" : ""} onClick=${() => set({ filter: name })}>${name}</button>`
        )}
      </nav>
      <ul>
        ${shown.map(
          (todo) => html`<li class=${todo.done ? "done" : ""}>
            <input type="checkbox" checked=${todo.done} onChange=${(event) => toggle(event, todo.id)} />
            <span>${todo.text}</span>
            <button onClick=${() => remove(todo.id)}>×</button>
          </li>`
        )}
      </ul>
    `;
  }
}
customElements.define("todo-app", TodoApp);

export const load = (todos) => set({ todos });
export const toggleAll = () => set({ todos: state.todos.map(flip) });
