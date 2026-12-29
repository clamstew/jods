import { FASTElement, html, observable, repeat } from "@microsoft/fast-element";

class Todos {
  constructor() {
    this.items = [];
    this.filter = "all";
    this.nextId = 1;
  }
}
observable(Todos.prototype, "items");
observable(Todos.prototype, "filter");

const todos = new Todos();

const remaining = () => todos.items.filter((item) => !item.done).length;

const visible = () =>
  todos.items.filter(
    (item) => todos.filter === "all" || item.done === (todos.filter === "done"),
  );

function add(x, { event }) {
  const input = event.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  todos.items = [...todos.items, { id: todos.nextId++, text, done: false }];
  input.value = "";
}

function toggle(item) {
  todos.items = todos.items.map((i) =>
    i.id === item.id ? { ...i, done: !i.done } : i,
  );
}

function remove(item) {
  todos.items = todos.items.filter((i) => i.id !== item.id);
}

class TodoApp extends FASTElement {}
class TodoCount extends FASTElement {}

TodoApp.define({
  name: "todo-app",
  template: html`
    <form @submit=${add}>
      <input name="text" />
      <button>Add</button>
    </form>
    <nav>
      ${repeat(
        ["all", "active", "done"],
        html`
          <button @click=${(filter) => (todos.filter = filter)}>
            ${(filter) => filter}
          </button>
        `,
      )}
    </nav>
    <ul>
      ${repeat(
        visible,
        html`
          <li>
            <input
              type="checkbox"
              :checked=${(x) => x.done}
              @change=${toggle}
            />
            <span>${(x) => x.text}</span>
            <button @click=${remove}>Remove</button>
          </li>
        `,
      )}
    </ul>
    <p>${remaining} left</p>
  `,
});

TodoCount.define({
  name: "todo-count",
  template: html`<span>${remaining} left</span>`,
});
