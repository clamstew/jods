import { history } from "jods/history";
import { persist, sync } from "jods/live";
import { define, html, store } from "jods/web";

const list = store({ todos: [] });
const mine = history(list);
persist(list, "todos"); // on this device: survives a reload while the server is away
const server = sync(list, "/live");

const add = event => {
  const { text } = event.target;
  // not randomUUID(): browsers lack it on plain http other than localhost
  const id = crypto.getRandomValues(new Uint32Array(4)).join("-");
  list.todos.push({ id, text: text.value, done: false });
  event.target.reset();
};

define("todo-app", () => html`
  <form @submit=${add}>
    <input id="new" name="text" aria-label="New task" autocomplete="off" required />
  </form>
  <ul>
    ${list.todos.map(todo => html`
      <li key=${todo.id}>
        <input type="checkbox" aria-label="Done" .checked=${todo.done} @change=${event => todo.done = event.target.checked} />
        <input type="text" aria-label="Task" .value=${todo.text} @input=${event => todo.text = event.target.value} />
        <button class="remove" @click=${() => list.todos.splice(list.todos.indexOf(todo), 1)}>Remove</button>
      </li>`)}
  </ul>
  <button id="undo" ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
  <button id="redo" ?disabled=${!mine.canRedo} @click=${mine.redo}>Redo</button>
  <p id="status">${server.open ? "online" : "offline"}</p>
`);
