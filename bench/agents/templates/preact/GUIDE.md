# Guide: Preact 11

Components are functions that return JSX. State lives in hooks, inside of a component, or in signals, which any file can use. When state changes, the components that use it draw again.

## Start

```tsx
import { render } from "preact";
import { useState } from "preact/hooks";

function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>;
}

render(<Counter />, document.querySelector("#app")!);
```

## State in a component

`useState` gives the value and a function to set it. The variable keeps its old value until the next draw. If the new value depends on the last one, pass a function: `setCount((count) => count + 1)`. For many related changes there is `useReducer`.

Do not change objects and arrays in state. Make new ones, or the page does not follow:

```tsx
setTodos([...todos, todo]);
setTodos(todos.map((t) => (t.id === id ? { ...t, done: true } : t)));
```

## Shared state with signals

A signal holds a value in `.value`. A component that reads it draws again when it changes. Signals can be made outside of components and imported anywhere:

```tsx
import { computed, signal } from "@preact/signals";

export const todos = signal<Todo[]>([]);
export const open = computed(() => todos.value.filter((todo) => !todo.done).length);

function addTodo(todo: Todo) {
  todos.value = [...todos.value, todo];
}
```

Give `.value` a new array or object, as above. Changing the old one is not noticed. `computed()` makes a value that follows from others. After a change, the next line already sees the new value. `batch(() => { ... })` combines several changes into one update. Inside of a component, use `useSignal()` and `useComputed()`.

## JSX

| You write | It does |
| --- | --- |
| `{value}` | Shows text, an element or a list. `null`, `undefined`, `true` and `false` show nothing |
| `onClick={fn}` | Listens for an event |
| `value={text}` | Sets the text of a field |
| `class="card"` | Sets an attribute. `className` works too |
| `disabled={busy}` | Adds or removes an attribute |

Text is always shown as text, never as HTML. Conditions are normal JavaScript: `{user && <b>{user.name}</b>}`.

## Components and props

```tsx
function TodoRow({ todo, onToggle }: { todo: Todo; onToggle: () => void }) {
  return <button onClick={onToggle}>{todo.text}</button>;
}

<TodoRow todo={todo} onToggle={() => toggle(todo.id)} />;
```

Hooks are called at the top of a component, not in conditions or loops. Do not copy props into state, except for a draft, for example in a form with a "Save" button. Calculate what follows from props and state while drawing.

## Lists

Use `map()`, and give each row a `key` that stays the same:

```tsx
<ul>
  {todos.value.map((todo) => (
    <li key={todo.id}>{todo.text}</li>
  ))}
</ul>
```

With a `key`, a row keeps its elements and its state when others are added, removed or moved. Do not use the index as the key.

## Forms

```tsx
function NewTodo() {
  const [text, setText] = useState("");

  function submit(event: Event) {
    event.preventDefault();
    addTodo({ id: crypto.randomUUID(), text, done: false });
    setText("");
  }

  return (
    <form onSubmit={submit}>
      <input value={text} onInput={(event) => setText(event.currentTarget.value)} />
      <button>Add</button>
    </form>
  );
}
```

Without `preventDefault()`, the page reloads. Use `onInput` for each letter; `onChange` comes when the field is left. A button that should not send the form needs `type="button"`. For a checkbox, use `checked` and `onChange`.

To reach an element, use a ref: `const input = useRef<HTMLInputElement>(null)`, then `<input ref={input} />` and `input.current?.focus()`.

## Timers and other things outside

Start them in `useEffect`, and return a function that stops them. The effect runs again when a value in the array has changed. List everything there that it reads. With `[]`, it runs once:

```tsx
function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time>{now.toLocaleTimeString()}</time>;
}
```

A function in an effect sees the values of the draw it was made in. `useRef` holds a value that can change without drawing.

To run code when a signal changes, use `effect(() => { ... })` from `@preact/signals`. It runs again when a signal it has read changes. It can return a clean-up function too, and gives back a function that stops it.

## Load data

Use `fetch` in an effect. The clean-up runs before the next request starts:

```tsx
useEffect(() => {
  let ignore = false;
  setLoading(true);
  setError("");
  fetch(`/api/users/${id}`)
    .then((response) => {
      if (!response.ok) throw new Error("Could not load the user");
      return response.json();
    })
    .then((user) => {
      if (!ignore) setUser(user);
    })
    .catch((error) => {
      if (!ignore) setError(error.message);
    })
    .finally(() => {
      if (!ignore) setLoading(false);
    });
  return () => {
    ignore = true;
  };
}, [id]);
```

Without `ignore`, a slow answer for an older `id` can replace the newer one.

## Save and undo

Preact has nothing of its own for this. Use `localStorage`, and check what you read. The `storage` event tells about changes from other tabs:

```tsx
function load(): Todo[] {
  try {
    const saved = JSON.parse(localStorage.getItem("todos") ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return []; // damaged
  }
}

export const todos = signal(load());

effect(() => {
  try {
    localStorage.setItem("todos", JSON.stringify(todos.value));
  } catch {
    // the storage is full
  }
});

window.addEventListener("storage", (event) => {
  if (event.key === "todos") todos.value = load();
});
```

For undo, keep two more signals, `past` and `future`. Each change makes a new array, so the old one can go into `past` as it is, and `future` gets empty.
