import { FASTElement, customElement, html, observable } from "@microsoft/fast-element";
import { repeat } from "@microsoft/fast-element/repeat.js";
import { volatile } from "@microsoft/fast-element/volatile.js";

class Todo {
  @observable done: boolean;
  text: string;

  constructor(text: string, done = false) {
    this.text = text;
    this.done = done;
  }
}

class State {
  @observable todos: Todo[] = [];
  @observable filter = "all";

  // volatile: what it reads is not the same each time
  @volatile get left() {
    return this.todos.filter((todo) => !todo.done).length;
  }
  @volatile get shown() {
    return this.todos.filter((todo) => this.filter === "all" || todo.done === (this.filter === "done"));
  }
  add(event: Event) {
    const field = (event.target as HTMLFormElement).elements.namedItem("text") as HTMLInputElement;
    const text = field.value.trim();
    if (text) this.todos = [...this.todos, new Todo(text)];
    field.value = "";
  }
  remove(todo: Todo) {
    this.todos = this.todos.filter((other) => other !== todo);
  }
}
const state = new State();

@customElement({
  name: "todo-count",
  template: html`<b>${() => state.left} left</b>`,
})
class TodoCount extends FASTElement {}

@customElement({
  name: "todo-app",
  template: html`
    <form @submit="${(_, c) => state.add(c.event)}"><input name="text" /><button>Add</button></form>
    <nav>
      ${repeat(
        () => ["all", "active", "done"],
        html<string>`<button class="${(name) => (name === state.filter ? "on" : "")}" @click="${(name) => (state.filter = name)}">${(name) => name}</button>`
      )}
    </nav>
    <ul>
      ${repeat(
        () => state.shown,
        html<Todo>`<li class="${(todo) => (todo.done ? "done" : "")}">
          <input type="checkbox" :checked="${(todo) => todo.done}" @change="${(todo) => (todo.done = !todo.done)}" />
          <span>${(todo) => todo.text}</span>
          <button @click="${(todo) => state.remove(todo)}">×</button>
        </li>`
      )}
    </ul>
  `,
})
class TodoApp extends FASTElement {}

export const load = (todos: Todo[]) => (state.todos = todos.map(({ text, done }) => new Todo(text, done)));
export const toggleAll = () => state.todos.forEach((todo) => (todo.done = !todo.done));
