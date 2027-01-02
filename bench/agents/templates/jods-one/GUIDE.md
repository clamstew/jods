# Guide: jods 8.0

State lives in plain objects made with `store()`. A component is a name and a function that returns HTML. When it reads a store, it draws again when that value changes.

Everything is imported from `"jods"`. All types, with an example for each, are on one page: `node_modules/jods/jods.d.ts`.

## Start

```ts
import { define, html, store } from "jods";

const counter = store({ count: 0 });

define("my-counter", () => html`<button @click=${() => counter.count++}>Clicked ${counter.count} times</button>`);
```

Use it like any HTML tag: `<my-counter></my-counter>`, or `document.createElement("my-counter")`.

## State

Change a store like any object. Nested changes and array methods count too: `todos.items.push(item)`, `item.done = true`. The next line already sees the new value. Several changes in one event draw the page once, and only what differs is changed in the page.

A store next to a component is shared by all elements of that name. For state of one element, write a class, see below. Export stores and import them where you need them.

`listOf()` makes a list that knows its rows, with their first values:

```ts
const todos = store({ items: listOf({ text: "", done: false }) });
todos.items.push({ text: "Milk" }); // { id: "…", text: "Milk", done: false }
type Todo = (typeof todos.items)[number];
```

Every row is whole and has an `id` of its own, also one that was saved. A first value of `null as number | null` allows both. A copy of a row gets an `id` of its own.

## Derived values

`computed()` in a store makes a value that follows from others. Read it like any other:

```ts
import { computed, listOf, store } from "jods";

export const todos = store({
  items: listOf({ text: "", done: false }),
  open: computed((): number => todos.items.filter((todo) => !todo.done).length),
});

todos.open; // 3
```

## Templates

| You write | It does |
| --- | --- |
| `${value}` | Shows text, another template or a list. `null` and `false` show nothing |
| `@click=${fn}` | Listens for an event |
| `.value=${text}` | Sets a property. Use it for fields, objects and lists |
| `class="card ${size}"` | Sets an attribute |
| `?disabled=${busy}` | Adds or removes an attribute |

Text is always shown as text, never as HTML. Set `.value` on a `<textarea>` too, do not put the text inside.

Conditions are normal JavaScript: `${user.name && html`<b>${user.name}</b>`}`.

## Components and props

The second argument lists the inputs and their first values. Pass objects with a dot:

```ts
define("todo-row", { todo: null as Todo | null }, ({ todo }) =>
  html`<button @click=${() => (todo!.done = !todo!.done)}>${todo!.text}</button>`
);
```

```ts
html`<todo-row .todo=${todo}></todo-row>`;
```

Pass the object from the store itself, and change it right there. Everyone who shows it is updated. Copy a prop into state only for a draft.

A class does the same, and can have state of its own and methods:

```ts
class TodoNote extends JodsElement {
  static props = { todo: null as Todo | null };
  state = store({ open: false });
  render({ todo }: typeof TodoNote.props) {
    return html`<button @click=${() => (this.state.open = !this.state.open)}>Note</button> ${this.state.open && todo!.note}`;
  }
}
TodoNote.define("todo-note");
```

## Lists

Use `map()`, and give the first element of each row a `key` that stays the same:

```ts
html`<ul>
  ${todos.items.map((todo) => html`<li key=${todo.id}>${todo.text}</li>`)}
</ul>`;
```

With a `key`, a row keeps its elements, focus and typed text when others are added, removed or moved. Do not use the index.

## Forms

```ts
const form = store({ text: "" });

function add() {
  todos.items.push({ text: form.text });
  form.text = "";
}

define("new-todo", () => html`
  <form @submit=${add}>
    <input .value=${form.text} @input=${(event) => (form.text = event.target.value)} />
    <button>Add</button>
  </form>
`);
```

`@submit` on a form without `action` does not reload the page. A button that should not send the form needs `type="button"`. For a checkbox, use `.checked` and `@change`. `event` needs no type in a template.

In a class, `this.querySelector()` reaches an element, and `onrender()` runs after each render, when the new elements are in the page.

## Timers and other things outside

Start them in `onconnect()` of a class and stop them in `ondisconnect()`. What takes a signal can use `this.signal`, which ends when the element is removed:

```ts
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

To run code when a store changes, outside of a component: `const stop = onUpdate(counter, () => console.log(counter.count))`. It runs now, and again after each change.

## Ask a server

`ask()` makes a value that comes from a server and follows your stores:

```ts
import { ask, store } from "jods";

const search = store({ text: "" });

const users = ask(async (get) => {
  const text = search.text.trim();
  if (!text) return [];
  await get.wait(300);
  return get<User[]>(`/api/users?q=${encodeURIComponent(text)}`);
});

users.value; // the last good answer, or undefined
users.busy; // it waits or asks for the text that is in the store now
users.error; // why the last try failed
users.again(); // asks again
```

It asks at once, and again when something changes that it read before its first `await`. `get` is `fetch` that gives the JSON and throws when the answer is not good. `get.wait(300)` waits until nobody has typed for so long. A late answer for an older text is dropped. `ask(fn, { every: 5000 })` asks again 5 seconds after each answer. If that fails, `value` stays. Make it next to the store, not in a template.

`action()` is for what you send:

```ts
const save = action(async (post) => {
  const { id } = await post<{ id: string }>("/api/users", { json: { name: form.name } });
  Object.assign(form, { name: "", id });
});

await save(); // true when it worked. It never throws
save.busy; // disable the button while this is true
save.error?.data; // what the server sent with the failure, if it did
```

## Save and undo

`persist` keeps a store in `localStorage`. It loads what was saved, saves each change, and takes over changes from other tabs. There is nothing to check or to catch: damaged data is skipped, and each saved row of a `listOf()` is whole.

```ts
import { persist } from "jods";

const saved = persist(todos, "todos");
```

When the storage is full or blocked, the page goes on without saving, and `saved.open` is false while that lasts.

`history` records each change of a store:

```ts
import { history } from "jods";

const todosHistory = history(todos); // after persist()

todosHistory.undo();
todosHistory.redo();
todosHistory.canUndo; // also canRedo, both can be read in render()
```

All changes of one event are one step. What is typed into a field is one step until the field is left or Enter is pressed, so write each letter to the store, and do nothing on focus or blur. Both work on the whole store, so keep other state in a store of its own.
