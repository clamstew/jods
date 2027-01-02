# jods for coding agents

A small app with a form, a list, saved state and undo. In JavaScript, leave out the types.

```ts
import { computed, store } from "jods";
import { JodsElement } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import { history } from "jods/history";
import { persist } from "jods/live";

type Todo = { id: string; text: string; done: boolean };

const todos = store({
  items: [] as Todo[],
  left: computed((): number => todos.items.filter(t => !t.done).length),
});
persist(todos, "todos");
const todosHistory = history(todos);

// What someone is typing: its own store, so it is not saved and makes no undo steps.
const form = store({ text: "" });

function add() {
  const text = form.text.trim();
  if (!text) return;
  todos.items.push({ id: crypto.randomUUID(), text, done: false });
  form.text = "";
}

class TodoApp extends JodsElement {
  field = h("input", { oninput: (e: Event) => form.text = (e.target as HTMLInputElement).value, onkeydown: (e: KeyboardEvent) => e.key === "Enter" && add() });
  list = h("ul");
  left = h("p");
  undo = h("button", { type: "button", onclick: () => todosHistory.undo() }, "Undo");
  redo = h("button", { type: "button", onclick: () => todosHistory.redo() }, "Redo");
  build(root: ParentNode) {
    root.append(this.field, h("button", { type: "button", onclick: add }, "Add"), this.list, this.left, this.undo, this.redo);
  }
  render() {
    this.field.value = form.text;
    reconcileList(this.list, todos.items, todo => todo.id, (todo, _i, li: HTMLLIElement = h("li")) => {
      li.replaceChildren(
        h("label", null, h("input", { type: "checkbox", ".checked": todo.done, onchange: () => todo.done = !todo.done }), " ", todo.text),
        h("button", { type: "button", onclick: () => todos.items = todos.items.filter(t => t.id !== todo.id) }, "Remove"),
      );
      return li;
    });
    this.left.textContent = todos.left + " left";
    this.undo.disabled = !todosHistory.canUndo;
    this.redo.disabled = !todosHistory.canRedo;
  }
}
TodoApp.define("todo-app");
```

- These import paths are exact. Coding agents start with jods/h. In the page: <todo-app></todo-app>. jods/web is one import for jods, jods/element and jods/html. A component that only shows something is define("todo-app", () => ... ) from jods/web.
- build() runs once and keeps inputs and buttons. render() runs again when a store value it read changes: once per event, right after your handler. There is no shadow root, so the page's CSS applies.
- Change the store directly: todos.items.push(x), todo.done = true. No copies with map() or {...}. Removing with filter() is fine.
- computed: read todos.left, without () or .value.
- persist(store, key) loads at once and saves by itself, undone changes too. Open tabs follow each other too. What should not be saved, or belongs to one tab, goes in another store. No options.
- Undo is .undo(), redo is .redo(). One turn is one step; `${h.currentIndex} / ${h.length}`; travelTo(h.length) is latest. Across turns, { throttleMs }.
- h(tag, props, ...children): onclick, oninput, ".checked", type. Keep inputs and buttons in build(), or they lose focus. Lists: reconcileList from jods/list, keyed by id.
- Enter in the field adds. Other buttons need type="button". crypto.randomUUID() needs HTTPS or localhost, and a recent runtime. Else: Math.random().toString(36).slice(2).
- Own UI: state = store({ open: false }). Plain fields not reactive (_x/#x). Share: import, prop, ancestor().
- Selected item: keep its id, s.selectedId = row.id, and find it with computed(). Not s.selected = row: after a reload, that is a copy.
- Other entries, with their types in `dist`: jods/html, jods/html/hydrate, jods/web, jods/live/server, jods/stream, jods/batch, jods/diff, jods/i18n, jods/react, jods/preact, jods/zod.
- Without a bundler: https://jods.run/tutorials/quickstart#no-build-html-note. Guides: https://jods.run
- A question, or something does not work: https://jods.run/faq.md
