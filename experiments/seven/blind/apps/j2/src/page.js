import { store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { saved, sync } from "jods/live";

const list = store({ todos: [] });
const mine = history(list);
sync(saved("list"), list); // kept on this device, also the changes the server does not have yet
const server = sync("/live", list);
// jods waits up to 45 s between two tries; an "online" event makes it try at once
setInterval(() => server.open || dispatchEvent(new Event("online")), 10_000);

class TodoApp extends JodsElement {
  add(event) {
    event.preventDefault();
    const { text } = event.target.elements;
    if (!text.value.trim()) return;
    list.todos.push({ id: crypto.randomUUID(), text: text.value, done: false });
    text.value = "";
  }
  render() {
    return html`
      <form @submit=${this.add}>
        <input id="new" name="text" aria-label="New task" placeholder="New task" autocomplete="off" />
      </form>
      <ul>
        ${list.todos.map(
          todo => html`<li key=${todo.id}>
            <input type="checkbox" aria-label="Done" .checked=${todo.done} @change=${event => todo.done = event.target.checked} />
            <input type="text" aria-label="Task" .value=${todo.text} @input=${event => todo.text = event.target.value} />
            <button class="remove" @click=${() => list.todos.splice(list.todos.indexOf(todo), 1)}>Remove</button>
          </li>`
        )}
      </ul>
      <button id="undo" ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
      <button id="redo" ?disabled=${!mine.canRedo} @click=${mine.redo}>Redo</button>
      <p id="status">${server.open ? "online" : "offline"}</p>
    `;
  }
}
TodoApp.define("todo-app");
