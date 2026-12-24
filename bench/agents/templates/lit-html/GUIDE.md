# Guide: lit-html 3

State lives in plain objects and arrays. Template functions turn it into HTML. After each change you call `render()` again, and lit-html changes only what differs in the page.

## Start

```ts
import { html, render } from "lit-html";

const counter = { count: 0 };

const app = () => html`<button @click=${add}>Clicked ${counter.count} times</button>`;

function add() {
  counter.count++;
  update();
}

function update() {
  render(app(), document.querySelector<HTMLElement>("#app")!);
}

update();
```

## State

Keep the state in normal objects, and change them as you like: `todos.items.push(todo)`, `todo.done = true`. lit-html does not watch them. Call `update()` after every change, wherever it comes from: a click, a timer, an answer from a server. Drawing the whole page again is fast, because a template only compares its values with the last ones. `render()` works at once, so the next line can already use the new elements.

Put state, changes and templates into files as you like, and import what you need. A small function that changes something and then calls `update()` keeps the two together.

Calculate what follows from the state in a function:

```ts
const open = () => todos.items.filter((todo) => !todo.done).length;
```

## Templates

| You write | It does |
| --- | --- |
| `${value}` | Shows text, another template or a list. `null`, `undefined` and `""` show nothing. `nothing` from `lit-html` does too |
| `@click=${fn}` | Listens for an event |
| `.value=${text}` | Sets a property. Use it for fields |
| `class="card ${size}"` | Sets an attribute |
| `?disabled=${busy}` | Adds or removes an attribute |

`false` is shown as text, so write conditions with `? :` and `nothing`:

```ts
html`${user ? html`<b>${user.name}</b>` : nothing}`;
```

Text is always shown as text, never as HTML. Set `.value` on a `<textarea>` too, do not put the text inside.

`classMap` from `lit-html/directives/class-map.js` sets classes from an object: `class=${classMap({ done: todo.done })}`.

## Parts of a page

A part is a function that takes data and returns a template. Use it inside of others:

```ts
const todoRow = (todo: Todo) => html`
  <button @click=${() => toggle(todo)}>${todo.text}</button>
`;

const app = () => html`<h1>Todos</h1>${todoRow(first)}`;
```

A part has no state of its own. What it needs to remember, such as an open menu or a draft, goes into the state too, for example by id.

## Lists

`map()` works for simple lists. When rows are moved, added or removed and have fields in them, use `repeat` with a key that stays the same:

```ts
import { repeat } from "lit-html/directives/repeat.js";

html`<ul>
  ${repeat(todos.items, (todo) => todo.id, (todo) => html`<li>${todo.text}</li>`)}
</ul>`;
```

With `repeat`, a row keeps its elements when others are added, removed or moved. With `map()`, the elements stay where they are and get other values. Do not use the index as the key. A row that is moved can lose the focus: call `focus()` again after `update()`.

## Forms

```ts
import { live } from "lit-html/directives/live.js";

const form = { text: "" };

function add(event: SubmitEvent) {
  event.preventDefault();
  todos.items.push({ id: crypto.randomUUID(), text: form.text, done: false });
  form.text = "";
  update();
}

const newTodo = () => html`
  <form @submit=${add}>
    <input
      .value=${live(form.text)}
      @input=${(event: Event) => (form.text = (event.target as HTMLInputElement).value)}
    />
    <button>Add</button>
  </form>
`;
```

lit-html compares a value with the one it has set last, not with what the user has typed since. `live()` compares it with what is in the field now. Use it for `.value` and `.checked` of fields.

Without `preventDefault()`, the page reloads. A button that should not send the form needs `type="button"`. For a checkbox, use `.checked` and `@change`.

To reach an element, use `event.currentTarget` in a listener, or a ref: `const input = createRef<HTMLInputElement>()` from `lit-html/directives/ref.js`, then `<input ${ref(input)} />` and `input.value?.focus()`.

## Timers and other things outside

There are no components that come and go, so start what the page needs once, next to the first `update()`:

```ts
const clock = { now: new Date() };

setInterval(() => {
  clock.now = new Date();
  update();
}, 1000);

window.addEventListener("focus", update);
```

What is only needed for a while, you stop yourself: keep the number from `setTimeout` and call `clearTimeout`, or pass the `signal` of an `AbortController` to `addEventListener` and `fetch`, and call its `abort()`.

## Load data

Use `fetch`, and keep the loading state next to the data. Draw before and after:

```ts
const users = { list: [] as User[], loading: false, error: "" };
let latest = 0;

async function loadUsers(q: string) {
  const call = ++latest;
  users.loading = true;
  users.error = "";
  update();
  try {
    const response = await fetch(`/api/users?q=${encodeURIComponent(q)}`);
    if (!response.ok) throw new Error("Could not load users");
    const list = await response.json();
    if (call === latest) users.list = list;
  } catch (error) {
    if (call === latest) users.error = (error as Error).message;
  } finally {
    if (call === latest) users.loading = false;
    update();
  }
}
```

Without `latest`, a slow answer for an older `q` can replace the newer one.

## Save and undo

lit-html has nothing of its own for this. Use `localStorage`, and check what you read. The `storage` event tells about changes from other tabs:

```ts
function load(): Todo[] {
  try {
    const saved = JSON.parse(localStorage.getItem("todos") ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return []; // damaged
  }
}

const todos = { items: load() };

function save() {
  try {
    localStorage.setItem("todos", JSON.stringify(todos.items));
  } catch {
    // the storage is full
  }
}

window.addEventListener("storage", (event) => {
  if (event.key !== "todos") return;
  todos.items = load();
  update();
});
```

For undo, put a copy of the items into a list `past` before each change, for example with `structuredClone()`, and empty `future`. Draw again after you put one back.
