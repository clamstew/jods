// The app of USAGE.md, word for word (without types)
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { persist } from "jods/persist/local";
const todos = store({
  items: [],
  left: computed(() => todos.items.filter(t => !t.done).length),
});
persist(todos, "todos", { validate: data => Array.isArray(data.items) });
const todosHistory = history(todos); // after persist()
const form = store({ text: "" });
function add() {
  const text = form.text.trim();
  if (!text) return;
  todos.items.push({ id: Date.now(), text, done: false });
  form.text = "";
}
class TodoApp extends JodsElement {
  render() {
    return html`
      <form @submit=${add}>
        <label>New todo <input .value=${form.text} @input=${e => form.text = e.target.value} /></label>
        <button>Add</button>
      </form>
      <ul>
        ${todos.items.map(
          todo => html`<li key=${todo.id}>
            <label>
              <input type="checkbox" .checked=${todo.done} @change=${() => todo.done = !todo.done} />
              ${todo.text}
            </label>
            <button @click=${() => todos.items = todos.items.filter(t => t.id !== todo.id)}>Remove</button>
          </li>`
        )}
      </ul>
      <p>${todos.left} left</p>
      <button ?disabled=${!todosHistory.canUndo} @click=${todosHistory.undo}>Undo</button>
      <button ?disabled=${!todosHistory.canRedo} @click=${todosHistory.redo}>Redo</button>
    `;
  }
}
TodoApp.define("todo-app");
app.append(document.createElement("todo-app"));
/*play
await page.fill("label input", "Milk"); await page.click("text=Add"); await sleep(50);
say("page:", await text()); await page.reload(); await sleep(150); say("after reload:", await text());
*/
