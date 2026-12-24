# Guide: React 19

Components are functions that return JSX. State lives in hooks, inside of a component. When state changes, the component and those inside of it draw again.

## Start

```tsx
import { useState } from "react";
import { createRoot } from "react-dom/client";

function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>;
}

createRoot(document.querySelector("#app")!).render(<Counter />);
```

## State

`useState` gives the value and a function to set it. The variable keeps its old value until the next draw. If the new value depends on the last one, pass a function: `setCount((count) => count + 1)`. Several changes in one event draw the page once.

Do not change objects and arrays in state. Make new ones, or the page does not follow:

```tsx
setTodos([...todos, todo]);
setTodos(todos.map((t) => (t.id === id ? { ...t, done: true } : t)));
```

When two components need the same state, move it to the closest component above both, and pass it down as props.

## Many changes in one place

A reducer collects all changes of one state in one function. It returns the new state and does nothing else:

```tsx
type Action = { type: "added"; todo: Todo } | { type: "removed"; id: string };

function reducer(todos: Todo[], action: Action) {
  switch (action.type) {
    case "added":
      return [...todos, action.todo];
    case "removed":
      return todos.filter((todo) => todo.id !== action.id);
  }
}

const [todos, dispatch] = useReducer(reducer, []);
dispatch({ type: "removed", id });
```

To give state to components far below, use `createContext` and `useContext`. State that lives outside of React is read with `useSyncExternalStore(subscribe, getSnapshot)`.

## JSX

| You write | It does |
| --- | --- |
| `{value}` | Shows text, an element or a list. `null`, `undefined`, `true` and `false` show nothing |
| `onClick={fn}` | Listens for an event |
| `value={text}` | Sets the text of a field. It needs `onChange` too |
| `className="card"` | Sets the class |
| `disabled={busy}` | Adds or removes an attribute |

Text is always shown as text, never as HTML. Conditions are normal JavaScript: `{user && <b>{user.name}</b>}`.

## Components and props

```tsx
function TodoRow({ todo, onToggle }: { todo: Todo; onToggle: () => void }) {
  return <button onClick={onToggle}>{todo.text}</button>;
}

<TodoRow todo={todo} onToggle={() => toggle(todo.id)} />;
```

Hooks are called at the top of a component, not in conditions or loops. Do not copy props into state, except for a draft, for example in a form with a "Save" button. Calculate what follows from props and state while drawing, not in an effect.

## Lists

Use `map()`, and give each row a `key` that stays the same:

```tsx
<ul>
  {todos.map((todo) => (
    <li key={todo.id}>{todo.text}</li>
  ))}
</ul>
```

With a `key`, a row keeps its elements and its state when others are added, removed or moved. Do not use the index as the key.

## Forms

```tsx
function NewTodo({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    onAdd(text);
    setText("");
  }

  return (
    <form onSubmit={submit}>
      <input value={text} onChange={(event) => setText(event.target.value)} />
      <button>Add</button>
    </form>
  );
}
```

Without `preventDefault()`, the page reloads. `onChange` comes for each letter. A button that should not send the form needs `type="button"`. For a checkbox, use `checked` and `onChange`.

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

A function in an effect sees the values of the draw it was made in. `useRef` holds a value that can change without drawing. In development, `StrictMode` runs each effect twice to show missing clean-up.

What a click or a key press causes belongs in the event handler, not in an effect.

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

React has nothing of its own for this. Use `localStorage`, and check what you read. The `storage` event tells about changes from other tabs:

```tsx
function load(): Todo[] {
  try {
    const saved = JSON.parse(localStorage.getItem("todos") ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return []; // damaged
  }
}

const [todos, setTodos] = useState(load);

useEffect(() => {
  try {
    localStorage.setItem("todos", JSON.stringify(todos));
  } catch {
    // the storage is full
  }
}, [todos]);

useEffect(() => {
  const follow = (event: StorageEvent) => {
    if (event.key === "todos") setTodos(load());
  };
  window.addEventListener("storage", follow);
  return () => window.removeEventListener("storage", follow);
}, []);
```

For undo, keep `{ past, present, future }` in one state. Each change makes a new array, so the old one can go into `past` as it is, and `future` gets empty.
