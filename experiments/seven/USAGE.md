# jods 7 for coding agents (trial)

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

**The store**
- It is plain data. Change it directly, on the page and on the server: `list.todos.push(x)`, `todo.done = true`. No copies.
- `computed()` is a key like the others: read `list.left`.
- Elements and `onUpdate(list, () => { … })` run once, a moment after the code that changed something. Need it at once, for example in a test? `flush()` from `jods`.

**The page**
- `render()` runs again when a value that it read changes. Focus and typed text stay. There is no shadow root: the CSS of the page applies.
- `html`: `@event`, `.property` (inputs, objects), `?attribute` (on or off), `attribute=${value}`, `key=${id}` on the first element of a row. Text is escaped. `null` and `false` show nothing.
- `@submit` does not reload the page. Other buttons in a form need `type="button"`.
- Props: `static props = { todo: null }`, `render({ todo })`, and `<todo-row .todo=${todo}></todo-row>`.

**Shared data**
- Each row needs an `id` that nobody else can make: `crypto.randomUUID()`. Not `length + 1`, not `nextId++`. Browsers have it with `https` and on `localhost`. To try a phone at `http://192.168.1.5`: `Math.random().toString(36).slice(2)`.
- Two people change different things at the same time: both stay. The same text or number: the later one stays, as a whole. Texts in a list, such as tags or votes, count one by one.
- Not `total++` for something that many people count. Give each one a row, or a name in a list, and count those.
- A row that moves between columns: one list, and a field `column`. Not one list for each column.
- What only this page needs, such as a filter or a chosen row, goes in another `store()`. Keep the id of the chosen row, not the row.
- `server.open`: connected? `server.waiting`: how many changes the server does not have yet. Both can be read in `render()`. It connects again by itself, at most 8 seconds after the server is back.
- `serve(list, socket, { canWrite: (path, value) => path[0] === "todos" })`: the server refuses the rest, and it goes back on the page that did it. A row stands in `path` with its id: `["todos", "x7", "text"]`. A deleted one has the value `undefined`. It has to answer at once: a Promise or an error counts as no. Say what is allowed, not what is forbidden: `path[2] !== "locked"` does not protect that field, because somebody can send the whole row.
- Whoever connects to `serve()` can read all of that store. So: one store for each board or room, and check who it is before `serve()`.

**Undo**
- One turn of code is one step. Typing in one field without a pause is one step too. `history()` can come before or after `sync()`.
- It takes back only what this page did. What others changed in the meantime stays.
- `mine.undo()`, `redo()`, `canUndo`, `canRedo`, `currentIndex`, `length`, `travelTo(n)`, `clear()`.

**A draft** (trial, `experiments/seven/draft/`)
- `const plan = draft(list)` from `jods/live`. `plan.store` is a copy that follows the list. Change it directly: `plan.store.todos.push(x)`. Nobody else sees that.
- `plan.changes`: what is different, each with `path`, `kind` ("add", "remove", "set", "move"), `was` and `is`. It can be read in `render()`.
- `plan.accept(change)`, `plan.reject(change)`, or without an argument for all. Accepting is one undo step of the list.
- Use it for what an AI agent proposes, for a form with Save and Cancel, for a preview: the same element can draw `plan.store`.
- If somebody changes a field in the list while a proposal for it waits, the proposal is gone: it was made for the old value.
