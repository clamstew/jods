import { html, define, store } from "hybrids";

const Todo = {
  id: true,
  text: "",
  done: false,
};

const TodoList = {
  id: true,
  filter: "all",
  items: [Todo],
};

store.set(TodoList, { id: 1, filter: "all", items: [] });

function remaining(list) {
  return list.items.filter((t) => !t.done).length;
}

function visible(list) {
  if (list.filter === "active") {
    return list.items.filter((t) => !t.done);
  }
  if (list.filter === "completed") {
    return list.items.filter((t) => t.done);
  }
  return list.items;
}

function addTodo(host, event) {
  event.preventDefault();
  const input = event.target.querySelector("input");
  const text = input.value.trim();
  if (!text) return;
  const list = store.get(TodoList, 1);
  store.set(list, {
    items: [...list.items, { text, done: false }],
  });
  input.value = "";
}

function toggleTodo(_, event) {
  const id = Number(event.currentTarget.dataset.id);
  const todo = store.get(Todo, id);
  store.set(todo, { done: !todo.done });
}

function removeTodo(_, event) {
  const id = Number(event.currentTarget.dataset.id);
  const list = store.get(TodoList, 1);
  store.set(list, {
    items: list.items.filter((t) => t.id !== id),
  });
}

function setFilter(_, event) {
  const filter = event.currentTarget.dataset.filter;
  store.set(store.get(TodoList, 1), { filter });
}

define({
  tag: "todo-app",
  list: store(TodoList, { id: 1 }),
  render: ({ list }) => html`
    <form onsubmit="${addTodo}">
      <input name="text" placeholder="What needs doing?" />
      <button type="submit">Add</button>
    </form>
    <div>
      <button data-filter="all" onclick="${setFilter}">All</button>
      <button data-filter="active" onclick="${setFilter}">Active</button>
      <button data-filter="completed" onclick="${setFilter}">Completed</button>
    </div>
    <ul>
      ${visible(list).map(
        (t) => html`
          <li>
            <label>
              <input
                type="checkbox"
                checked="${t.done}"
                data-id="${t.id}"
                onchange="${toggleTodo}"
              />
              ${t.text}
            </label>
            <button data-id="${t.id}" onclick="${removeTodo}">Remove</button>
          </li>
        `,
      )}
    </ul>
    <p>${remaining(list)} left</p>
  `,
});

define({
  tag: "todo-count",
  list: store(TodoList, { id: 1 }),
  render: ({ list }) => html` <span>${remaining(list)} left</span> `,
});
