import { define, html, store } from "hybrids";

const Todo = { id: true, text: "", done: false };

define({
  tag: "todo-count",
  todos: store([Todo]),
  render: ({ todos }) => html`<b>${todos.filter((todo) => !todo.done).length} left</b>`,
});

function add(host, event) {
  event.preventDefault();
  const field = event.target.elements.text;
  const text = field.value.trim();
  if (text) store.set(Todo, { text });
  field.value = "";
}
const show = (name) => (host) => {
  host.filter = name;
};
const toggle = (todo) => () => store.set(todo, { done: !todo.done });
const remove = (todo) => () => store.set(todo, null);

define({
  tag: "todo-app",
  filter: "all",
  todos: store([Todo]),
  shown: ({ todos, filter }) => todos.filter((todo) => filter === "all" || todo.done === (filter === "done")),
  render: ({ shown, filter }) => html`
    <form onsubmit="${add}"><input name="text" /><button>Add</button></form>
    <nav>
      ${["all", "active", "done"].map(
        (name) => html`<button class="${name === filter ? "on" : ""}" onclick="${show(name)}">${name}</button>`
      )}
    </nav>
    <ul>
      ${shown.map((todo) =>
        html`<li class="${todo.done ? "done" : ""}">
          <input type="checkbox" checked="${todo.done}" onchange="${toggle(todo)}" />
          <span>${todo.text}</span>
          <button onclick="${remove(todo)}">×</button>
        </li>`.key(todo.id)
      )}
    </ul>
  `,
});

export const load = (todos) => {
  for (const todo of store.get([Todo])) store.set(todo, null);
  for (const { text, done } of todos) store.set(Todo, { text, done });
};
export const toggleAll = () => store.get([Todo]).forEach((todo) => store.set(todo, { done: !todo.done }));
