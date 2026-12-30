# jods 7 for coding agents (trial, with the command)

A shared to-do list. It is saved on the device, works offline, is live for everybody, and undo takes back only what was done on this page. This one file is the whole app:

`todo-app.js`

```js
import { history } from "jods/history";
import { persist, sync } from "jods/live";
import { computed, define, html, store } from "jods/web";

const list = store({
  todos: [],
  left: computed(() => list.todos.filter(todo => !todo.done).length),
});
const mine = history(list);
persist(list, "list"); // on this device: after a reload, in other tabs, offline
const server = sync(list, "/live"); // everybody else

const add = event => {
  list.todos.push({ id: crypto.randomUUID(), text: event.target.text.value, done: false });
  event.target.reset();
};

define("todo-app", () => html`
  <form @submit=${add}>
    <label>New todo <input name="text" autocomplete="off" required /></label>
  </form>
  <ul>
    ${list.todos.map(todo => html`
      <li key=${todo.id}>
        <input type="checkbox" .checked=${todo.done} @change=${() => todo.done = !todo.done} />
        <input .value=${todo.text} @input=${event => todo.text = event.target.value} />
        <button @click=${() => list.todos.splice(list.todos.indexOf(todo), 1)}>Remove</button>
      </li>`)}
  </ul>
  <p>${list.left} left</p>
  <button ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
  <button ?disabled=${!mine.canRedo} @click=${mine.redo}>Redo</button>
  <p>${server.open ? "Online" : "Offline"}${server.waiting ? `, ${server.waiting} not sent yet` : ""}</p>
`);
```

Start it: `npx jods todo-app.js`. That makes a page with `<todo-app>`, gives the browser jods, and is the server for `sync(list, "/live")`. There is no `index.html`, no server code and no build.

**The command**
- Each address of `sync()` is a store of its own on the server. It begins with what the first page brings, and is kept in the folder `.jods`.
- The page is the same at every address, for example at `/trip/vienna`. So this gives each address its own data, and a link is an invitation: `persist(board, location.pathname)` and `sync(board, location.pathname)`.
- `--port 3000` or the variable `PORT`. `--data folder` instead of `.jods`. `--host`: other computers can open it too. `--name todo.example.com`: with this name.
- `NODE_ENV=production`: smaller files, and with `https` or on `localhost` the page also opens without a network.
- An `index.html` and a `todo-app.css` next to the file are used. `import "./part.js"` works, `.ts` too. The browser gets only files whose names stand in a file of the app, and pictures, fonts and sounds. Nothing else of the folder.
- Everybody who can open the page can change everything in it. For rules or a sign-in, see "A server of your own".

**The store**
- It is plain data. Change it directly: `list.todos.push(x)`, `todo.done = true`. No copies.
- `computed()` is a key like the others: read `list.left`.
- Elements and `onUpdate(list, () => { … })` run once, a moment after the code that changed something. Need it at once, for example in a test? `flush()` from `jods`.

**The page**
- The function of `define()` runs again when a value that it read changes. It returns the template itself. Focus and typed text stay. There is no shadow root: the CSS of the page applies.
- `html`: `@event`, `.property` (inputs, objects), `?attribute` (on or off), `attribute=${value}`, `key=${id}` on the first element of a row. Text is escaped. `null` and `false` show nothing.
- `@submit` does not reload the page. Other buttons in a form need `type="button"`.
- A part with props: `define("todo-row", { todo: null }, ({ todo }) => html`…`)`, and `<todo-row .todo=${todo}></todo-row>`.
- To do something when it comes or goes, write a class: `class TodoApp extends JodsElement` with `render()`, `onconnect()`, `ondisconnect()`, and then `TodoApp.define("todo-app")`.

**Shared data**
- Each row needs an `id` that nobody else can make: `crypto.randomUUID()`. Not `length + 1`, not `nextId++`. Without `https`, browsers have it only on `localhost`: the command adds it.
- Two people change different things at the same time: both stay. The same text or number: the later one stays, as a whole. Texts in a list, such as tags or votes, count one by one.
- Not `total++` for something that many people count. Give each one a row, or a name in a list, and count those.
- A row that moves between columns: one list, and a field `column`. Not one list for each column.
- What only this page needs, such as a filter or a chosen row, goes in another `store()`. Keep the id of the chosen row, not the row.
- `server.open`: connected? `server.waiting`: how many changes the server does not have yet. Both can be read in a component. It connects again by itself, at most 8 seconds after the server is back.

**Undo**
- One turn of code is one step. Typing in one field without a pause is one step too. `history()` can come before or after `sync()`.
- It takes back only what this page did. What others changed in the meantime stays.
- `mine.undo()`, `redo()`, `canUndo`, `canRedo`, `currentIndex`, `length`, `travelTo(n)`, `clear()`.

**A server of your own**, for rules or a sign-in. `todo-app.js` stays as it is. You write `index.html` with `<todo-app></todo-app>` and `<script type="module" src="todo-app.js">`, a build (for example with esbuild), and `server.js` with `express` and `ws` from npm:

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

- `serve(list, socket, { canWrite: (path, value) => path[0] === "todos" })`: the server refuses the rest, and it goes back on the page that did it. A row stands in `path` with its id: `["todos", "x7", "text"]`. A deleted one has the value `undefined`. It has to answer at once: a Promise or an error counts as no. Say what is allowed, not what is forbidden: `path[2] !== "locked"` does not protect that field, because somebody can send the whole row.
- Whoever connects to `serve()` can read all of that store. So: one store for each board or room, and check who it is before `serve()`.
