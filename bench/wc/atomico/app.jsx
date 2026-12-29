/** @jsxImportSource atomico */
import { c, useListener, useUpdate } from "atomico";

const todos = { items: [], filter: "all", nextId: 1 };
const changes = new EventTarget();

function update(patch) {
  Object.assign(todos, patch);
  changes.dispatchEvent(new Event("change"));
}

const remaining = () => todos.items.filter((item) => !item.done).length;

const visible = () =>
  todos.items.filter(
    (item) => todos.filter === "all" || item.done === (todos.filter === "done"),
  );

function add(event) {
  event.preventDefault();
  const input = event.target.elements.text;
  const text = input.value.trim();
  if (!text) return;
  update({
    items: [...todos.items, { id: todos.nextId++, text, done: false }],
  });
  input.value = "";
}

function toggle(id) {
  update({
    items: todos.items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)),
  });
}

function remove(id) {
  update({ items: todos.items.filter((i) => i.id !== id) });
}

const changesRef = { current: changes };
const useTodos = () => useListener(changesRef, "change", useUpdate());

const TodoApp = c(() => {
  useTodos();
  return (
    <host>
      <form onsubmit={add}>
        <input name="text" />
        <button>Add</button>
      </form>
      <nav>
        {["all", "active", "done"].map((filter) => (
          <button key={filter} onclick={() => update({ filter })}>
            {filter}
          </button>
        ))}
      </nav>
      <ul>
        {visible().map((item) => (
          <li key={item.id}>
            <input
              type="checkbox"
              checked={item.done}
              onchange={() => toggle(item.id)}
            />
            <span>{item.text}</span>
            <button onclick={() => remove(item.id)}>Remove</button>
          </li>
        ))}
      </ul>
      <p>{remaining()} left</p>
    </host>
  );
});

const TodoCount = c(() => {
  useTodos();
  return (
    <host>
      <span>{remaining()} left</span>
    </host>
  );
});

customElements.define("todo-app", TodoApp);
customElements.define("todo-count", TodoCount);
