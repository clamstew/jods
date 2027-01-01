import { beforeEach, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../index";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { persist } from "../../live";

beforeEach(() => localStorage.clear());

// The examples in docs/docs/intro.md, in order.
it("the introduction works as written", async () => {
  const list: any = store({
    todos: [],
    left: computed(() => list.todos.filter((todo: any) => !todo.done).length),
  });
  const mine = history(list);
  persist(list, "list");
  class TodoApp extends JodsElement {
    add(event: any) {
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
            (todo: any) => html`<li key=${todo.id}>
              <input type="checkbox" .checked=${todo.done} @change=${() => (todo.done = !todo.done)} />
              <input .value=${todo.text} @input=${(event: any) => (todo.text = event.target.value)} />
              <button @click=${() => list.todos.splice(list.todos.indexOf(todo), 1)}>Remove</button>
            </li>`
          )}
        </ul>
        <p>${list.left} left</p>
        <button ?disabled=${!mine.canUndo} @click=${mine.undo}>Undo</button>
        <button ?disabled=${!mine.canRedo} @click=${mine.redo}>Redo</button>
      `;
    }
  }
  TodoApp.define("todo-app");
  const el = document.createElement("todo-app");
  document.body.append(el);
  flush();
  expect(el.querySelector("p")!.textContent).toBe("0 left");

  list.todos.push({ id: crypto.randomUUID(), text: "milk", done: false });
  flush();
  expect(list.left).toBe(1);
  list.todos[0].done = true;
  flush();
  expect(list.left).toBe(0);
  await Promise.resolve();
  expect(el.querySelector("p")!.textContent).toBe("0 left");
  expect(json(list).left).toBe(0);

  const log = vi.fn();
  onUpdate(list, () => log(list.left));
  list.todos[0].done = false;
  flush();
  expect(log.mock.calls.flat()).toEqual([0, 1]);
  mine.undo();
  flush();
  expect(list.todos[0].done).toBe(true);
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
