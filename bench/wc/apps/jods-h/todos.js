import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";

const state = store({
  todos: [],
  filter: "all",
  get left() {
    return this.todos.filter((todo) => !todo.done).length;
  },
});

class TodoCount extends JodsElement {
  render() {
    return h("b", null, `${state.left} left`);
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

// A row stays for its id. The todo in it can be another object later, so the row looks for it
const at = (id) => state.todos.findIndex((todo) => todo.id === id);
function row({ id }) {
  const toggle = () => (state.todos[at(id)].done = !state.todos[at(id)].done);
  const remove = () => state.todos.splice(at(id), 1);
  return h("li", null, h("input", { type: "checkbox", onchange: toggle }), h("span"), h("button", { onclick: remove }, "×"));
}

class TodoApp extends JodsElement {
  build(root) {
    this.filters = ["all", "active", "done"].map((name) => h("button", { onclick: () => (state.filter = name) }, name));
    this.list = h("ul");
    root.append(
      h("form", { onsubmit: add }, h("input", { name: "text" }), h("button", null, "Add")),
      h("nav", null, ...this.filters),
      this.list
    );
  }
  render() {
    const { todos, filter } = state;
    for (const button of this.filters) button.className = button.textContent === filter ? "on" : "";
    const shown = todos.filter((todo) => filter === "all" || todo.done === (filter === "done"));
    reconcileList(this.list, shown, (todo) => todo.id, (todo, _, li = row(todo)) => {
      const [box, text] = li.children;
      li.className = todo.done ? "done" : "";
      box.checked = todo.done;
      if (text.textContent !== todo.text) text.textContent = todo.text;
      return li;
    });
  }
}
TodoApp.define("todo-app");

export const load = (todos) => (state.todos = todos);
export const toggleAll = () => state.todos.forEach((todo) => (todo.done = !todo.done));
