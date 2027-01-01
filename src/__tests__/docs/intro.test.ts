import { beforeEach, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../index";
import { JodsElement } from "../../element";
import { h } from "../../h";
import { history } from "../../history";
import { html } from "../../html";
import { reconcileList } from "../../list";
import { persist } from "../../live";

beforeEach(() => localStorage.clear());

// The examples in docs/docs/intro.md, in order.
it("the introduction works as written", async () => {
  const todos: any = store({
    items: [],
    left: computed(() => todos.items.filter((todo: any) => !todo.done).length),
  });
  persist(todos, "todos");
  const todosHistory = history(todos);
  const form = store({ text: "" });
  function add() {
    const text = form.text.trim();
    if (!text) return;
    todos.items.push({ id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2), text, done: false });
    form.text = "";
  }
  class TodoApp extends JodsElement {
    field = h("input", { oninput: (event: any) => (form.text = event.target.value), onkeydown: (event: any) => event.key === "Enter" && add() });
    list = h("ul");
    left = h("p");
    undo = h("button", { type: "button", onclick: () => todosHistory.undo() }, "Undo");
    redo = h("button", { type: "button", onclick: () => todosHistory.redo() }, "Redo");
    build(root: ParentNode) {
      root.append(this.field, h("button", { type: "button", onclick: add }, "Add"), this.list, this.left, this.undo, this.redo);
    }
    render() {
      this.field.value = form.text;
      reconcileList(this.list, todos.items, (todo: any) => todo.id, (todo: any, _i: number, li: HTMLLIElement = h("li") as HTMLLIElement) => {
        li.replaceChildren(
          h("label", null, h("input", { type: "checkbox", ".checked": todo.done, onchange: () => (todo.done = !todo.done) }), " ", todo.text),
          h("button", { type: "button", onclick: () => (todos.items = todos.items.filter((item: any) => item.id !== todo.id)) }, "Remove"),
        );
        return li;
      });
      this.left.textContent = todos.left + " left";
      this.undo.disabled = !todosHistory.canUndo;
      this.redo.disabled = !todosHistory.canRedo;
    }
  }
  TodoApp.define("todo-app");
  const el = document.createElement("todo-app");
  document.body.append(el);
  flush();
  expect(el.querySelector("p")!.textContent).toBe("0 left");

  todos.items.push({ id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2), text: "milk", done: false });
  flush();
  expect(todos.left).toBe(1);
  todos.items[0].done = true;
  flush();
  expect(todos.left).toBe(0);
  await Promise.resolve();
  expect(el.querySelector("p")!.textContent).toBe("0 left");
  expect(json(todos).left).toBe(0);

  const log = vi.fn();
  onUpdate(todos, () => log(todos.left));
  todos.items[0].done = false;
  flush();
  expect(log.mock.calls.flat()).toEqual([0, 1]);
  todosHistory.undo();
  flush();
  expect(todos.items[0].done).toBe(true);
  el.remove();
});

// docs/docs/dynamics-system.md
it("the page about the idea works as written", async () => {
  const stash: any = store({ acorns: 0, goal: 10 });
  stash.missing = computed(() => Math.max(0, stash.goal - stash.acorns));
  stash.full = computed(() => stash.missing === 0);
  class IdeaStash extends JodsElement {
    render() {
      return html`<p>${stash.full ? "Full!" : `${stash.missing} to go`}</p>`;
    }
  }
  IdeaStash.define("idea-stash");
  const el = document.createElement("idea-stash");
  document.body.append(el);
  onUpdate(stash, () => {
    document.title = stash.full ? "Full!" : "Gathering";
  });
  expect([el.textContent, document.title]).toEqual(["10 to go", "Gathering"]);
  stash.acorns = 10;
  await Promise.resolve();
  expect([stash.missing, el.textContent, document.title]).toEqual([0, "Full!", "Full!"]);
  el.remove();
});
