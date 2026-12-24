import { expect, it } from "vitest";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { store } from "../../index";

// "Do props go into state?" in docs/docs/guides/web-components.md
it("a prop from the store is shared, and a draft is not", async () => {
  const list = store({
    todos: [
      { text: "Nap", done: false },
      { text: "Eat", done: false },
    ],
  });
  class TodoRow extends JodsElement {
    static props = { todo: null as any };
    render({ todo }: any) {
      return html`
        <button @click=${() => (todo.done = !todo.done)}>
          ${todo.done ? "✅" : "⬜"} ${todo.text}
        </button>
      `;
    }
  }
  TodoRow.define("todo-row");
  class TodoEdit extends JodsElement {
    static props = { todo: null as any };
    draft = store({ text: "" });
    copied: unknown = null;

    render({ todo }: any) {
      const { draft } = this;
      // Another todo: start a new draft.
      if (this.copied !== todo) {
        this.copied = todo;
        draft.text = todo.text;
      }
      return html`
        <input
          .value=${draft.text}
          @input=${(e: any) => (draft.text = e.target.value)}
        />
        <button @click=${() => (todo.text = draft.text)}>Save</button>
      `;
    }
  }
  TodoEdit.define("todo-edit");

  const root = document.createElement("div");
  root.innerHTML = "<todo-row></todo-row><todo-edit></todo-edit>";
  const [row, edit] = Array.from(root.children) as any[];
  row.todo = edit.todo = list.todos[0];
  document.body.append(root);

  row.querySelector("button").click();
  expect(list.todos[0].done).toBe(true);

  const input = edit.querySelector("input");
  expect(input.value).toBe("Nap");
  input.value = "Sleep";
  input.dispatchEvent(new Event("input"));
  await Promise.resolve();
  expect(row.textContent).toContain("✅ Nap");
  edit.querySelector("button").click();
  await Promise.resolve();
  expect(row.textContent).toContain("✅ Sleep");

  // Another todo while a draft is open: the draft must not be saved into it.
  input.value = "Lost";
  input.dispatchEvent(new Event("input"));
  await Promise.resolve();
  edit.todo = list.todos[1];
  await Promise.resolve();
  expect(input.value).toBe("Eat");
  edit.querySelector("button").click();
  expect(list.todos.map((todo) => todo.text)).toEqual(["Sleep", "Eat"]);
  root.remove();
});
