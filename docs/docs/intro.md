---
sidebar_position: 1
---

# 🐿️ 🦆 Introduction to jods

**jods is a Web Components abstraction with a real store.** Your state is a plain JavaScript object. Change it, and every component that shows it updates.

A shared to-do list. It is saved on the device, works offline, is live for everybody, and undo takes back only what was done on this page.

`page.js`

```js
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { persist, sync } from "jods/live";

const list = store({
  todos: [],
  left: computed(() => list.todos.filter(todo => !todo.done).length),
});
const mine = history(list);
persist(list, "list"); // on this device: after a reload, in other tabs, offline
const server = sync(list, "/live"); // everybody else

class TodoApp extends JodsElement {
  add(event) {
    list.todos.push({ id: crypto.randomUUID(), text: event.target.text.value, done: false });
    event.target.reset();
  }
  render() {
    return html`
      <form @submit=${this.add}>
        <label>New todo <input name="text" autocomplete="off" required /></label>
      </form>
      <ul>
        ${list.todos.map(
          todo => html`<li key=${todo.id}>
            <input type="checkbox" .checked=${todo.done} @change=${() => todo.done = !todo.done} />
            <input .value=${todo.text} @input=${event => todo.text = event.target.value} />
            <button @click=${() => list.todos.splice(list.todos.indexOf(todo), 1)}>Remove</button>
          </li>`
        )}
      </ul>
      <p>${list.left} left</p>
      <button ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
      <button ?disabled=${!mine.canRedo} @click=${mine.redo}>Redo</button>
      <p>${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}</p>
    `;
  }
}
TodoApp.define("todo-app"); // <todo-app></todo-app>
```

```html
<todo-app></todo-app>
```

`server.js`, in Node, with `express` and `ws` from npm

```js
import express from "express";
import { WebSocketServer } from "ws";
import { store } from "jods";
import { persist, serve } from "jods/live/server";

const list = store({ todos: [] });
persist(list, "list.jsonl"); // before the first page connects

const server = express().use(express.static("public")).listen(3000);
new WebSocketServer({ server, path: "/live" }).on("connection", socket => serve(list, socket));
```

If the page comes from somewhere else, for example from Vite: `sync(list, "ws://localhost:3000/live")`.

That is a complete app. Add a todo, and only the list changes. There are no actions, reducers or setters to learn, and you do not subscribe or clean up. The markup is `jods/html`. For a smaller bundle, `jods/h` writes the same page with `h()`. `jods/element` is the class under both.

## Install

```bash
npm install jods
```

To try it in a real project, follow the [quickstart](./tutorials/quickstart). It takes 5-10 minutes.

**Browsers:** Chrome and Edge 93, Firefox 92, Safari 15.4, or later. CSS in `static styles` needs Firefox 101 or Safari 16.4. **Node:** 18 or later.

## Values that follow from other values

`left` is a `computed()` in the store. Read `list.left` like any other key.

```js
list.todos.push({ id: crypto.randomUUID(), text: "milk", done: false });
list.left; // 1
list.todos[0].done = true;
list.left; // 0
```

Use it in `render()` like any other value. A `computed()` updates by itself, and runs again only when something it reads has changed.

In TypeScript, put it in the store from the start, with a return type: `left: computed((): number => ...)`. Give an empty list its type too: `todos: [] as Todo[]`. A getter (`get left()`) works too, but runs again each time it is read. `computed()` keeps its result.

## Already using React or Preact?

Use only the store. You can move over one component at a time later, or not at all:

```jsx
// or from "jods/preact"
import { useJods } from "jods/react";

function TodoLeft() {
  const { left } = useJods(list);
  return <p>{left} left</p>;
}
```

The component renders again when something that it read changes.

## Do more with the same object

```js
import { json, onUpdate } from "jods";

// Runs now, and after every change
onUpdate(list, () => {
  console.log(list.left);
});

// { todos: [...], left: 0 }
json(list);
```

`persist()`, `sync()` and `history()` are already in the app above. Each extra is its own import, so you only ship what you use:

| You want to | Use |
| --- | --- |
| Build components without a framework | [`jods/html`](./guides/web-components), then [`jods/h`](./guides/web-components#when-to-use-which), then [`jods/element`](./guides/web-components) |
| Use React, Preact, Remix or React Router | [Framework integrations](./guides/framework-integrations) |
| Undo and redo | [`jods/history`](./time-travel-debugging) |
| Keep state after a reload, in every tab | [`jods/live`](./guides/save-and-share) |
| Share it between people | [`jods/live`](./guides/save-and-share#with-everybody-else) |
| Show data as it arrives | [`jods/stream`](./streaming) |
| Translate your app | [`jods/i18n`](./i18n) |

The core has no dependencies. See [exact sizes](./bundle-size).

## Next

- [⚡ Quickstart: an acorn counter](./tutorials/quickstart) (5-10 minutes)
- [🌀 The idea behind jods](./dynamics-system), in one example
- [🧩 Organize your state](./guides/complex-state-patterns) when the app grows
- [⚡ Which tool when](./guides/performance-best-practices), on one page
- [🧠 Build an LLM chat portal](./tutorials/llm-portal) (30 minutes)
