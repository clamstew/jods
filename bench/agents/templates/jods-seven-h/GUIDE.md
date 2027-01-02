# Guide: jods 7.0

State lives in plain objects made with `store()`. Components are classes: `build()` runs once, `render()` again when a store value that it read changes.

## Start

```ts
import { store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";

const counter = store({ count: 0 });

class MyCounter extends JodsElement {
  button = h("button", { onclick: () => counter.count++ });
  build(root: ParentNode) {
    root.append(this.button);
  }
  render() {
    this.button.textContent = `Clicked ${counter.count} times`;
  }
}
MyCounter.define("my-counter");
```

Use it like any HTML tag: `h("my-counter")`.

## State

Change a store like any object. Nested changes and array methods count too: `todos.items.push(item)`, `item.done = true`. The next line already sees the new value. Several changes in one event draw the page once.

A store outside of the class is shared. For state of one element, make the store a field: `state = store({ open: false })`. Plain fields draw nothing. In TypeScript, give the first value its type: `store({ items: [] as Todo[] })`. Export stores and import them where you need them.

## Derived values

`computed()` in a store makes a value that follows from others. Read it like any other:

```ts
import { computed, store } from "jods";

export const todos = store({
  items: [] as Todo[],
  open: computed((): number => todos.items.filter((todo) => !todo.done).length),
});

todos.open; // 3
```

## Elements

`h(tag, props, ...children)` makes an element. Without props, pass `null`:

| You write | It does |
| --- | --- |
| a child | Shows text, an element or a list of them. `null`, `undefined` and `false` show nothing |
| `onclick: fn` | Listens for an event |
| `".value": text` | Sets a property. Use it for fields, objects and lists |
| `class: "card"` | Sets an attribute |
| `disabled: busy` | Adds or removes an attribute |

Text is always shown as text, never as HTML. Make inputs and buttons once, as fields of the class. In `render()`, set what changes: `this.field.value`, `this.button.disabled`, `this.note.hidden`. The rest can be made anew: `this.info.replaceChildren(h("b", null, user.name))`.

## Components and props

List the inputs and their defaults in `static props`, and pass objects with a dot:

```ts
class TodoRow extends JodsElement<typeof TodoRow.props> {
  static props = { todo: null as Todo | null };
  button = h("button", { onclick: () => (this.todo!.done = !this.todo!.done) });
  build(root: ParentNode) {
    root.append(this.button);
  }
  render({ todo }: TodoRow) {
    this.button.textContent = todo!.text;
  }
}
TodoRow.define("todo-row");

h("todo-row", { ".todo": todo });
```

Pass the object from the store itself, and change it right there. Copy a prop into state only for a draft.

## Lists

`reconcileList()` keeps one element for each key. The last function gets the old element of a row, or `undefined`:

```ts
import { reconcileList } from "jods/list";

// in render()
reconcileList(this.list, todos.items, (todo) => todo.id, (todo, index, old?: HTMLElement) => old ?? h("li", null, h("todo-row", { ".todo": todo })));
```

So a row keeps its focus and typed text when others change. An `old` row that shows values itself has to be filled again.

## Forms

```ts
const form = store({ text: "" });

function add() {
  todos.items.push({ id: crypto.randomUUID(), text: form.text, done: false });
  form.text = "";
}

class NewTodo extends JodsElement {
  field = h("input", { oninput: () => (form.text = this.field.value) });
  build(root: ParentNode) {
    root.append(h("form", { onsubmit: (event: Event) => (event.preventDefault(), add()) }, this.field, h("button", null, "Add")));
  }
  render() {
    this.field.value = form.text;
  }
}
NewTodo.define("new-todo");
```

A form reloads the page without `preventDefault()`. Other buttons in it need `type: "button"`. For a checkbox, use `.checked` and `onchange`.

## Timers and other things outside

Start them in `onconnect()` and stop them in `ondisconnect()`. What takes a signal can use `this.signal`, which ends when the element is removed:

```ts
class LiveClock extends JodsElement {
  state = store({ now: new Date() });
  timer = 0;
  time = h("time");
  build(root: ParentNode) {
    root.append(this.time);
  }
  onconnect() {
    this.timer = window.setInterval(() => (this.state.now = new Date()), 1000);
    window.addEventListener("focus", () => this.update(), { signal: this.signal });
  }
  ondisconnect() {
    clearInterval(this.timer);
  }
  render() {
    this.time.textContent = this.state.now.toLocaleTimeString();
  }
}
LiveClock.define("live-clock");
```

To run code when a store changes, outside of a component: `const stop = onUpdate(counter, () => console.log(counter.count))`. It runs now, and after each change.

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

Without `latest`, a slow older answer can replace the newer one.

## Save and undo

`persist` from `jods/live` keeps a store in `localStorage`. It loads what was saved, saves each change, and takes over changes from other tabs. There are no options. Check the data after `persist()`:

```ts
import { persist } from "jods/live";

persist(todos, "todos");
if (!Array.isArray(todos.items)) todos.items = [];
```

When the storage is full or blocked, the page goes on without saving. `persist()` returns a function whose `open` is false while that lasts.

`history` records each change of a store:

```ts
import { history } from "jods/history";

const todosHistory = history(todos); // after persist()

todosHistory.undo();
todosHistory.redo();
todosHistory.canUndo; // also canRedo, both can be read in render()
```

All changes of one event are one step, and so is text typed without a pause. Both work on the whole store, so keep other state in a store of its own.
