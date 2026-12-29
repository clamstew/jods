import { Element } from "@lume/element";
import { For } from "solid-js";
import html from "solid-js/html";
import { createStore } from "solid-js/store";

const [state, setState] = createStore({ todos: [], filter: "all" });
const left = () => state.todos.filter((todo) => !todo.done).length;
const shown = () => state.todos.filter((todo) => state.filter === "all" || todo.done === (state.filter === "done"));

class TodoCount extends Element {
  static elementName = "todo-count";
  template = () => html`<b>${left} left</b>`;
}
TodoCount.defineElement();

function add(event) {
  event.preventDefault();
  const field = event.target.elements.text;
  const text = field.value.trim();
  if (text) setState("todos", state.todos.length, { id: crypto.randomUUID(), text, done: false });
  field.value = "";
}
const flip = (done) => !done;
const toggle = (id) => setState("todos", (todo) => todo.id === id, "done", flip);
const remove = (id) => setState("todos", (todos) => todos.filter((todo) => todo.id !== id));

class TodoApp extends Element {
  static elementName = "todo-app";
  template = () => html`
    <form onsubmit=${add}><input name="text" /><button>Add</button></form>
    <nav>
      ${["all", "active", "done"].map(
        (name) => html`<button class=${() => (name === state.filter ? "on" : "")} onclick=${() => setState("filter", name)}>${name}</button>`
      )}
    </nav>
    <ul>
      <${For} each=${shown}>
        ${(todo) => html`<li class=${() => (todo.done ? "done" : "")}>
          <input type="checkbox" checked=${() => todo.done} onchange=${() => toggle(todo.id)} />
          <span>${() => todo.text}</span>
          <button onclick=${() => remove(todo.id)}>×</button>
        </li>`}
      <//>
    </ul>
  `;
}
TodoApp.defineElement();

export const load = (todos) => setState("todos", todos);
export const toggleAll = () => setState("todos", () => true, "done", flip);
