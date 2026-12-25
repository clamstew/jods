# Guide: Solid 2

Components are functions that return JSX. They run once. State lives in signals and stores, which any file can use. When state changes, only the places in the JSX that read it change.

## Start

```tsx
import { render } from "@solidjs/web";
import { createSignal } from "solid-js";

function Counter() {
  const [count, setCount] = createSignal(0);
  return <button onClick={() => setCount((count) => count + 1)}>Clicked {count()} times</button>;
}

render(() => <Counter />, document.querySelector("#app")!);
```

Version 2 differs from 1: there is no `solid-js/web`, `solid-js/store`, `onMount`, `batch` or `createResource`.

## State

A signal gives a function to read it and one to set it. Call it to read: `count()`. After setting it, reads give the old value until the event is over. `flush()` from `solid-js` applies the changes at once, also to the page.

For objects and lists, use a store. Read it like an object, and change it in a function that gets a draft:

```tsx
import { createStore } from "solid-js";

export const [todos, setTodos] = createStore<Todo[]>([]);

setTodos((todos) => { todos.push(todo); });
setTodos((todos) => { todos.find((t) => t.id === id)!.done = true; });
setTodos((todos) => todos.filter((t) => t.id !== id)); // a new list
```

Signals and stores can be made outside of components and imported anywhere.

## Derived values

A function is enough. In a component, `createMemo()` does the same and calculates only when something has changed:

```tsx
export const open = () => todos.filter((todo) => !todo.done).length;

open(); // 3
```

## JSX

| You write | It does |
| --- | --- |
| `{count()}` | Shows text, an element or a list. `null`, `undefined` and `false` show nothing |
| `onClick={fn}` | Listens for an event |
| `value={text()}` | Sets the text of a field |
| `class={["card", { done: todo.done }]}` | Sets an attribute. Classes can be a string, a list or an object |
| `disabled={busy()}` | Adds or removes an attribute |

Text is always shown as text, never as HTML. For conditions, use `<Show>`:

```tsx
<Show when={user()} fallback={<p>Nobody</p>}>
  {(user) => <b>{user().name}</b>}
</Show>
```

## Components and props

```tsx
function TodoRow(props: { todo: Todo; onRemove: () => void }) {
  return <button onClick={() => props.onRemove()}>{props.todo.text}</button>;
}

<TodoRow todo={todo} onRemove={() => remove(todo.id)} />;
```

Read props as `props.todo`, and do not take them apart: `{ todo }` would keep the first value. Pass values, not signals: `value={count()}`. Read state in the JSX, in a memo or in a handler, not at the top of a component, because that runs only once. Do not set state there either.

## Lists

Use `<For>`. It keeps the row of an object as long as the object is in the list:

```tsx
<ul>
  <For each={todos}>{(todo, index) => <li>{index() + 1}. {todo.text}</li>}</For>
</ul>
```

So a row keeps its elements and its state when others are added, removed or moved. If the objects are made new, for example by loading them again, give a key: `<For each={list()} keyed={(todo) => todo.id}>`. Then `todo` is a function too: `todo().text`.

## Forms

```tsx
function NewTodo() {
  const [text, setText] = createSignal("");

  function add(event: SubmitEvent) {
    event.preventDefault();
    setTodos((todos) => { todos.push({ id: crypto.randomUUID(), text: text(), done: false }); });
    setText("");
  }

  return (
    <form onSubmit={add}>
      <input value={text()} onInput={(event) => setText(event.currentTarget.value)} />
      <button>Add</button>
    </form>
  );
}
```

Without `preventDefault()`, the page reloads. Use `onInput` for each letter; `onChange` comes when the field is left. A button that should not send the form needs `type="button"`. For a checkbox, use `checked` and `onChange`.

To reach an element: `let input!: HTMLInputElement`, then `<input ref={input} />` and `input.focus()`.

## Timers and other things outside

Start them in `onSettled`, and return a function that stops them:

```tsx
function Clock() {
  const [now, setNow] = createSignal(new Date());
  onSettled(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  });
  return <time>{now().toLocaleTimeString()}</time>;
}
```

To run code when state changes, use `createEffect` in a component. It takes two functions. The first reads, the second acts and can return a clean-up function: `createEffect(() => count(), (count) => { document.title = `${count}`; })`.

## Load data

A memo can be a promise. `<Loading>` waits for it, and `<Errored>` shows what went wrong. When `id()` changes, an older answer is dropped:

```tsx
const user = createMemo(async (): Promise<User> => {
  const response = await fetch(`/api/users/${id()}`);
  if (!response.ok) throw new Error("Could not load the user");
  return response.json();
});

<Errored fallback={(error, reset) => <button onClick={reset}>Try again</button>}>
  <Loading fallback={<p>Loading…</p>} on={id()}>
    <b>{user().name}</b>
  </Loading>
</Errored>;
```

Without `on`, the old user stays in the page until the new one is there. Read signals before the first `await`. `refresh(user)` loads again. You can also use `fetch` in a handler and keep the result in signals. Then make sure yourself that a slow, older answer does not replace a newer one.

## Save and undo

Solid has nothing of its own for this. Use `localStorage`, and check what you read. The `storage` event tells about changes from other tabs:

```tsx
function load(): Todo[] {
  try {
    const saved = JSON.parse(localStorage.getItem("todos") ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return []; // damaged
  }
}

export const [todos, setTodos] = createStore(load());

window.addEventListener("storage", (event) => {
  if (event.key === "todos") setTodos(reconcile(load(), "id"));
});

// in a component
createEffect(
  () => JSON.stringify(todos),
  (text) => {
    try {
      localStorage.setItem("todos", text);
    } catch {
      // the storage is full
    }
  }
);
```

`reconcile` keeps the objects that are still there, found by `id`. For undo, keep two more signals, `past` and `future`. Before each change, put `snapshot(todos)`, a plain copy, into `past`, and empty `future`. Go back with `setTodos(reconcile(copy, "id"))`.
