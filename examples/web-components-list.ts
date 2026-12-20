/**
 * Optional `jods/list` keyed reconcile + `jods/h` + `jods/element`.
 *
 * Run in a browser after building:
 *   import from "../dist/index.js", "../dist/element.js",
 *   "../dist/h.js", and "../dist/list.js"
 */
import { store } from "../dist/index.js";
import { JodsElement, define } from "../dist/element.js";
import { h } from "../dist/h.js";
import { reconcileList } from "../dist/list.js";
import { batch } from "../dist/batch.js";

const todos = store({
  items: [{ id: 1, text: "Try jods", done: false }],
  draft: "",
  nextId: 2,
});

class TodoList extends JodsElement {
  store = todos;
  declare input: HTMLInputElement;
  declare ul: HTMLUListElement;

  build(root: ParentNode) {
    this.input = h("input", {
      oninput: () => {
        todos.draft = this.input.value;
      },
    });
    this.ul = h("ul");
    const form = h(
      "form",
      {
        onsubmit: (e: Event) => {
          e.preventDefault();
          const text = todos.draft.trim();
          if (!text) return;
          batch(todos, () => {
            todos.items.push({
              id: todos.nextId++,
              text,
              done: false,
            });
            todos.draft = "";
          });
        },
      },
      this.input,
      h("button", { type: "submit" }, "Add")
    );
    this.ul.onclick = (e: Event) => {
      const t = e.target as HTMLElement;
      const li = t.closest("li");
      if (!li) return;
      const id = Number(li.dataset.id);
      const item = todos.items.find((row) => row.id === id);
      if (!item) return;
      if (t.matches("[data-toggle]")) item.done = !item.done;
      if (t.matches("[data-del]")) {
        todos.items = todos.items.filter((row) => row.id !== id);
      }
      if (t.matches("[data-up]")) {
        const i = todos.items.indexOf(item);
        if (i > 0) {
          const next = todos.items.slice();
          const swap = next[i - 1];
          next[i - 1] = next[i];
          next[i] = swap;
          todos.items = next;
        }
      }
    };
    this.ul.oninput = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (!t.matches("[data-edit]")) return;
      const li = t.closest("li");
      if (!li) return;
      const item = todos.items.find((row) => row.id === Number(li.dataset.id));
      if (item) item.text = t.value;
    };
    root.append(form, this.ul);
  }

  render() {
    if (this.input.value !== todos.draft) this.input.value = todos.draft;
    reconcileList(
      this.ul,
      todos.items,
      (item) => item.id,
      (item, _index, node: HTMLLIElement | undefined) => {
        const li =
          node ??
          h(
            "li",
            { "data-id": String(item.id) },
            h("input", { type: "checkbox", "data-toggle": "" }),
            h("input", { "data-edit": "" }),
            h("button", { type: "button", "data-up": "" }, "Up"),
            h("button", { type: "button", "data-del": "" }, "Delete")
          );
        const box = li.querySelector("[data-toggle]") as HTMLInputElement;
        const edit = li.querySelector("[data-edit]") as HTMLInputElement;
        box.checked = item.done;
        if (edit.value !== item.text) edit.value = item.text;
        li.classList.toggle("done", item.done);
        return li;
      }
    );
  }
}

define("x-todo-list", TodoList);
document.body.append(new TodoList());
