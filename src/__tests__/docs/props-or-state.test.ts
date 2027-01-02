import { afterEach, describe, expect, it } from "vitest";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { store, flush } from "../../index";

// The edit form in "Do props go into state?" in docs/docs/guides/web-components.md
class TodoEdit extends JodsElement {
  static props = { todo: null as any };
  render({ todo }: any) {
    const save = (event: any) => {
      todo.text = event.target.elements.text.value;
      event.target.reset();
    };
    return html`
      <form @submit=${save}>
        <input name="text" value=${todo.text} />
        <button>Save</button>
      </form>
    `;
  }
}
TodoEdit.define("todo-edit");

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
  const root = document.createElement("div");
  root.innerHTML = "<todo-row></todo-row><todo-edit></todo-edit>";
  const [row, edit] = Array.from(root.children) as any[];
  row.todo = edit.todo = list.todos[0];
  document.body.append(root);

  row.querySelector("button").click();
  flush();
  expect(list.todos[0].done).toBe(true);

  const input = edit.querySelector("input");
  flush();
  expect(input.value).toBe("Nap");
  input.value = "Sleep";
  list.todos[0].done = false;
  list.todos[0].done = true;
  await Promise.resolve();
  expect(input.value).toBe("Sleep");
  expect(row.textContent).toContain("✅ Nap");
  edit.querySelector("button").click();
  await Promise.resolve();
  expect(row.textContent).toContain("✅ Sleep");
  root.remove();
});

describe("the edit form", () => {
  const setup = () => {
    const list = store({
      open: 1,
      todos: [
        { id: 1, text: "Nap" },
        { id: 2, text: "Eat" },
        { id: 3, text: "Play" },
      ],
    });
    class EditPage extends JodsElement {
      render() {
        const open = list.todos.find((todo) => todo.id === list.open);
        return html`
          <ul>
            ${list.todos.map(
              (todo) =>
                html`<todo-edit key=${todo.id} .todo=${todo}></todo-edit>`,
            )}
          </ul>
          <main>
            ${html`<todo-edit key=${open!.id} .todo=${open}></todo-edit>`}
          </main>
        `;
      }
    }
    const tag = `edit-page-${++pages}`;
    EditPage.define(tag);
    const page = document.body.appendChild(document.createElement(tag));
    const row = (index: number) => page.querySelectorAll("ul todo-edit")[index];
    return { list, page, row };
  };
  let pages = 0;
  /** The page renders, and then each row that got another item. */
  const paint = () => new Promise((done) => setTimeout(done));
  const field = (form: Element) => form.querySelector("input")!;
  const save = (form: Element) => form.querySelector("button")!.click();
  const texts = (list: any) => list.todos.map((todo: any) => todo.text);
  /** What an undo or another tab does: the same item, in a new object. */
  const copy = (todo: any, change = {}) => ({
    id: todo.id,
    text: todo.text,
    ...change,
  });

  afterEach(() => document.body.replaceChildren());

  it.each<[string, (todos: any[]) => any[], number, string[]]>([
    ["new objects", (t) => t.map((x) => copy(x)), 1, ["Nap", "Mine", "Play"]],
    [
      "the same text",
      (t) => t.map((x) => copy(x, x.id === 2 ? { text: "Theirs" } : {})),
      1,
      ["Nap", "Mine", "Play"],
    ],
    [
      "a deleted item",
      (t) => t.slice(1).map((x) => copy(x)),
      0,
      ["Mine", "Play"],
    ],
    [
      "an item in front",
      (t) => [{ id: 9, text: "New" }, ...t.map((x) => copy(x))],
      2,
      ["New", "Nap", "Mine", "Play"],
    ],
    [
      "another order",
      (t) => [t[1], t[2], t[0]].map((x) => copy(x)),
      0,
      ["Mine", "Play", "Nap"],
    ],
  ])("keeps typed text through %s", async (_name, change, index, saved) => {
    const { list, row } = setup();
    list.open = 3;
    await paint();
    field(row(1)).value = "Mine";
    list.todos = change(list.todos) as any;
    await paint();
    expect(field(row(index)).value).toBe("Mine");
    save(row(index));
    expect(texts(list)).toEqual(saved);
  });

  it("keeps typed text through an undo", async () => {
    const { list, row } = setup();
    const steps = history(list);
    list.todos[0].text = "Sleep";
    await paint();
    field(row(1)).value = "Mine";
    steps.undo();
    await paint();
    expect(field(row(1)).value).toBe("Mine");
    save(row(1));
    flush();
    expect(texts(list)).toEqual(["Nap", "Mine", "Play"]);
    steps.destroy();
  });

  it("shows later changes from the store after a save", async () => {
    const { list, row } = setup();
    field(row(1)).value = "Mine";
    save(row(1));
    await paint();
    expect(field(row(1)).value).toBe("Mine");
    list.todos[1].text = "Theirs";
    await paint();
    expect(field(row(1)).value).toBe("Theirs");
  });

  it("does not save a draft into the next item shown in the same place", async () => {
    const { list, page } = setup();
    const main = page.querySelector("main")!;
    field(main).value = "Lost";
    list.open = 2;
    await paint();
    expect(field(main).value).toBe("Eat");
    save(main);
    expect(texts(list)).toEqual(["Nap", "Eat", "Play"]);
  });
});
