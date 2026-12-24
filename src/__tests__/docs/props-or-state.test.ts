import { expect, it } from "vitest";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { store } from "../../index";

// "Do props go into state?" in docs/docs/guides/web-components.md
it("a prop from the store is shared, and a draft is not", async () => {
  const list = store({ todos: [{ text: "Nap", done: false }] });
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

    onconnect() {
      this.draft.text = (this as any).todo.text;
    }

    render({ todo }: any) {
      const { draft } = this;
      return html`
        <input
          .value=${draft.text}
          @input=${(e: any) => (draft.text = e.target.value)}
        />
        <button @click=${() => (todo.text = draft.text)}>
          Save
        </button>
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
  root.remove();
});
