import { html, define, store } from "hybrids";

const Todo = { id: true, text: "", done: false };

const Todos = {
  items: [Todo],
  filter: "all",
  remaining: ({ items }) => items.filter((item) => !item.done).length,
  visible: ({ items, filter }) =>
    items.filter(
      (item) => filter === "all" || item.done === (filter === "done"),
    ),
};

function add({ todos }, event) {
  event.preventDefault();
  const input = event.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  store.set(todos, { items: [...todos.items, { text }] });
  input.value = "";
}

define({
  tag: "todo-app",
  todos: store(Todos),
  render: ({ todos }) => html`
    <form onsubmit="${add}">
      <input name="text" />
      <button>Add</button>
    </form>
    <nav>
      ${["all", "active", "done"].map(
        (filter) => html`
          <button onclick="${() => store.set(todos, { filter })}">
            ${filter}
          </button>
        `,
      )}
    </nav>
    <ul>
      ${todos.visible.map((item) =>
        html`
          <li>
            <input
              type="checkbox"
              checked="${item.done}"
              onchange="${html.set(item, "done")}"
            />
            <span>${item.text}</span>
            <button
              onclick="${() => store.set(todos, { items: todos.items.filter((i) => i.id !== item.id) })}"
            >
              Remove
            </button>
          </li>
        `.key(item.id),
      )}
    </ul>
    <p>${todos.remaining} left</p>
  `,
});

define({
  tag: "todo-count",
  todos: store(Todos),
  render: ({ todos }) => html`<span>${todos.remaining} left</span>`,
});
