# Guide: jods 4.6

State lives in plain objects made with `store()`. A component is one function given to `define()`, or a class. When it reads a store, it draws again when that value changes.

## Start

```ts
import { store } from "jods";
import { html } from "jods/html";
import { define } from "../lib/define";

const counter = store({ count: 0 });

define("my-counter", () => html`<button @click=${() => counter.count++}>Clicked ${counter.count} times</button>`);
```

Use it like any HTML tag: `<my-counter></my-counter>`, or `document.createElement("my-counter")`.

## State

Change a store like any object. Nested changes and array methods count too: `todos.items.push(item)`, `item.done = true`. The next line already sees the new value. Several changes in one event draw the page once, and only what differs is changed in the page.

A store outside of a component is shared. For state of one element, use a class with a field: `state = store({ open: false })`. In TypeScript, give the first value its type: `store({ items: [] as Todo[] })`. Export stores and import them where you need them.

## Derived values

`computed()` makes a value that follows from others. Call it to read it:

```ts
import { computed } from "jods";

export const open = computed(() => todos.items.filter((todo) => !todo.done).length);

open(); // 3
```

## Templates

| You write | It does |
| --- | --- |
| `${value}` | Shows text, another template or a list. `null`, `undefined` and `false` show nothing |
| `@click=${fn}` | Listens for an event |
| `.value=${text}` | Sets a property. Use it for fields, objects and lists |
| `class="card ${size}"` | Sets an attribute |
| `?disabled=${busy}` | Adds or removes an attribute |

Text is always shown as text, never as HTML. Set `.value` on a `<textarea>` too, do not put the text inside.

Conditions are normal JavaScript: `${user.name && html`<b>${user.name}</b>`}`.

## Components and props

List the inputs and their defaults after the tag, and pass objects with a dot:

```ts
define("todo-row", { todo: null as Todo | null }, ({ todo }) =>
  html`<button @click=${() => (todo!.done = !todo!.done)}>${todo!.text}</button>`
);
```

```ts
html`<todo-row .todo=${todo}></todo-row>`;
```

Pass the object from the store itself, and change it right there. Everyone who shows it is updated. Copy a prop into state only for a draft, for example in a form with a "Save" button.

## Lists

Use `map()`, and give the first element of each row a `key` that stays the same:

```ts
html`<ul>
  ${todos.items.map((todo) => html`<li key=${todo.id}>${todo.text}</li>`)}
</ul>`;
```

With a `key`, a row keeps its elements, its focus and its typed text when others are added, removed or moved. Do not use the index as the key.

## Forms

```ts
const form = store({ text: "" });

function add() {
  todos.items.push({ id: crypto.randomUUID(), text: form.text, done: false });
  form.text = "";
}

define("new-todo", () => html`
  <form @submit=${add}>
    <input .value=${form.text} @input=${(event) => (form.text = event.target.value)} />
    <button>Add</button>
  </form>
`);
```

`@submit` on a form without `action` does not reload the page. A button that should not send the form needs `type="button"`. For a checkbox, use `.checked` and `@change`.

To reach an element, use `document.querySelector()`, or `this.querySelector()` in a class. A class can have `onrender()`, which runs after each render, when the new elements are in the page.

## Classes, timers and other things outside

Write a class when a component has state of its own, or something to start and stop. The function is then `render()`, and props go into `static props = { ... }`: `render({ todo }: typeof TodoRow.props)`.

Start things in `onconnect()` and stop them in `ondisconnect()`. What takes a signal can use `this.signal`, which ends when the element is removed:

```ts
import { JodsElement } from "jods/element";

class LiveClock extends JodsElement {
  state = store({ now: new Date() });
  timer = 0;
  onconnect() {
    this.timer = window.setInterval(() => (this.state.now = new Date()), 1000);
    window.addEventListener("focus", () => this.update(), { signal: this.signal });
  }
  ondisconnect() {
    clearInterval(this.timer);
  }
  render() {
    return html`<time>${this.state.now.toLocaleTimeString()}</time>`;
  }
}
LiveClock.define("live-clock");
```

To run code when a store changes, outside of a component: `const stop = counter.subscribe(() => console.log(counter.count))`.

## Load data

Use `fetch`, and keep the loading state next to the data:

```ts
export const users = store({ list: [] as User[], loading: false, error: "" });
let latest = 0;

export async function loadUsers(q: string) {
  const call = ++latest;
  users.loading = true;
  users.error = "";
  try {
    const response = await fetch(`/api/users?q=${encodeURIComponent(q)}`);
    if (!response.ok) throw new Error("Could not load users");
    const list = await response.json();
    if (call === latest) users.list = list;
  } catch (error) {
    if (call === latest) users.error = (error as Error).message;
  } finally {
    if (call === latest) users.loading = false;
  }
}
```

Without `latest`, a slow answer for an older `q` can replace the newer one.

## Save and undo

`persist` keeps a store in `localStorage`. It loads what was saved, saves each change, and takes over changes from other tabs. With `validate`, it loads only data that passes your check:

```ts
import { persist } from "jods/persist/local";

persist(todos, "todos", { validate: (data: any) => Array.isArray(data.items) });
```

When the storage is full, the page goes on without saving, and you are not told. `persist(localStorage, todos, { key: "todos", onError })` from `jods/persist` tells you, but it does not take over changes from other tabs.

`history` records each change of a store:

```ts
import { history } from "jods/history";

const todosHistory = history(todos); // after persist()

todosHistory.undo();
todosHistory.redo();
todosHistory.canUndo; // also canRedo, both can be read in render()
```

Several changes in `batch(todos, () => { ... })` from `jods/batch` are one step. Both work on the whole store, so keep other state in a store of its own.
