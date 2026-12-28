# jods for coding agents

A small app with a form, a list, saved state and undo. In JavaScript, leave out the types.

```ts
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { history } from "jods/history";
import { html } from "jods/html";
import { persist } from "jods/persist/local";

type Todo = { id: number; text: string; done: boolean };

const todos = store({
  items: [] as Todo[],
  left: computed((): number => todos.items.filter(t => !t.done).length),
});
persist(todos, "todos", { validate: data => Array.isArray(data.items) });
const todosHistory = history(todos); // after persist()

// What someone is typing: its own store, so it is not saved and makes no undo steps.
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
```

- These import paths are exact. A component is a class with render(), registered after it with .define(). In the page: <todo-app></todo-app>.
- render() runs again when a store value it read changes: once per event, right after your handler. Focus and typed text stay. There is no shadow root, so the page's CSS applies.
- Change the store directly: todos.items.push(x), todo.done = true. No copies with map() or {...}. Removing with filter() is fine.
- computed: read todos.left, without () or .value.
- persist(store, key) loads at once and saves by itself, undone changes too. When validate returns false, the start values stay. Open tabs follow each other too, so do not add sync for that. What belongs to one tab goes in another store.
- Undo is .undo(), redo is .redo(). history() comes after persist(), or Undo removes what was loaded. One step per write (from another tab too), 49 back at most, gone after a reload. Several writes as one: batch(todos, () => { ... }) from jods/batch.
- html: @event, .property (inputs, textarea, objects), ?attribute (on or off), attribute=${value}, key=${id} on a row's first element. Text is escaped. null and false show nothing. Return one template, never a bare list.
- @submit does not reload the page: no preventDefault(). Other buttons in a form need type="button".
- Edit form with Save: <form @submit=${e => { todo.text = e.target.elements.text.value; e.target.reset(); }}> with <input name="text" value=${todo.text}>. Not .value= here: each render would put the saved text back. In a <textarea>: .defaultValue=. As a component, with a key: <main><todo-edit key=${todo.id} .todo=${todo}></todo-edit></main> (before 5.0, key only works in its own html: ${html`<todo-edit key=...>`}). No copied draft.
- Props: static props = { todo: null as any }, render({ todo }: typeof TodoRow.props), and <todo-row .todo=${todo}>.
- Share state: import { cart } from "./stores"; pass .tabs=${this.tabs}; or ancestor(this, ParentClass) with if (!host) throw (walks slots). Lit: @lit/context. jods/context is gone in 6.0.
- Selected item: keep its id, s.selectedId = row.id, and find it with computed(). Not s.selected = row: after a reload or an undo, that is a copy.
- Other entries, with their types in `dist`: jods/h, jods/html/hydrate, jods/list, jods/persist, jods/persist/adapters, jods/persist/filter, jods/persist/session, jods/persist/indexeddb, jods/sync, jods/sync/protect, jods/stream, jods/batch, jods/diff, jods/i18n, jods/react, jods/preact, jods/zod.
- Without a bundler: https://jods.run/tutorials/quickstart#no-build-html-note. Guides: https://jods.run
- A question, or something does not work: https://jods.run/faq.md
