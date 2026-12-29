import { c, useEffect, useState } from "atomico";

// Atomico shares state down a tree, with a context. These two elements have no common parent, so it is a hook by hand
let state = { todos: [], filter: "all" };
const listeners = new Set();
function set(part) {
  state = { ...state, ...part };
  listeners.forEach((listener) => listener(state));
}
function useShared() {
  const [now, setNow] = useState(state);
  useEffect(() => {
    listeners.add(setNow);
    return () => listeners.delete(setNow);
  }, []);
  return now;
}

const TodoCount = c(() => {
  const { todos } = useShared();
  return (
    <host>
      <b>{todos.filter((todo) => !todo.done).length} left</b>
    </host>
  );
});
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

const TodoApp = c(() => {
  const { todos, filter } = useShared();
  const shown = todos.filter((todo) => filter === "all" || todo.done === (filter === "done"));
  return (
    <host>
      <form onsubmit={add}>
        <input name="text" />
        <button>Add</button>
      </form>
      <nav>
        {["all", "active", "done"].map((name) => (
          <button class={name === filter ? "on" : ""} onclick={() => set({ filter: name })}>
            {name}
          </button>
        ))}
      </nav>
      <ul>
        {shown.map((todo) => (
          <li key={todo.id} class={todo.done ? "done" : ""}>
            <input type="checkbox" checked={todo.done} onchange={() => toggle(todo.id)} />
            <span>{todo.text}</span>
            <button onclick={() => remove(todo.id)}>×</button>
          </li>
        ))}
      </ul>
    </host>
  );
});
customElements.define("todo-app", TodoApp);

export const load = (todos) => set({ todos });
export const toggleAll = () => set({ todos: state.todos.map(flip) });
