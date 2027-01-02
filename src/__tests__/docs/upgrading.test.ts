import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { flush, json, onUpdate, store } from "../../index";
import { JodsElement } from "../../element";
import { html } from "../../html";
import { html as adopt } from "../../html/hydrate";
import { persist } from "../../live";

// The part "From version 6" of docs/docs/upgrading.md. The code comes from the page, so the two stay together.
const page = readFileSync("docs/docs/upgrading.md", "utf8");
function run(heading: string, names: Record<string, unknown>, back = "") {
  const code = page.split(`{#${heading}}`)[1].match(/```js\n([\s\S]*?)```/)![1].replace(/^import .*\n/gm, "");
  return new Function(...Object.keys(names), `${code}\nreturn { ${back} };`)(...Object.values(names));
}

let n = 0;
function mount(El: any, inside = "") {
  El.define(`x-upgrading-${n++}`);
  const el = new El();
  el.innerHTML = inside;
  document.body.append(el);
  return el as InstanceType<typeof JodsElement>;
}

afterEach(() => {
  document.body.textContent = "";
  localStorage.clear();
  vi.restoreAllMocks();
});

it("skips the first run, and only that one", () => {
  const send = vi.fn();
  const { form } = run("skip-first", { send, json, onUpdate, store }, "form") as { form: { name: string } };
  flush();
  expect(send).not.toHaveBeenCalled();
  form.name = "Pip";
  flush();
  expect(send.mock.calls).toEqual([[{ name: "Pip" }]]);
});

it("follows a store from another library until the element is gone", () => {
  let count = 1;
  const heard = new Set<() => void>();
  const cart = { getState: () => ({ count }), subscribe: (fn: () => void) => (heard.add(fn), () => void heard.delete(fn)) };
  const { CartCount } = run("other-store", { cart, html, JodsElement }, "CartCount");
  const el = mount(CartCount);
  expect(el.textContent).toBe("1");
  count = 2;
  heard.forEach((fn) => fn());
  flush();
  expect(el.textContent).toBe("2");
  el.remove();
  expect(heard.size).toBe(0);
});

it("one call of 6.x with validate and onError", () => {
  const open = (text: string) => {
    localStorage.setItem("board", text);
    const { board, saved } = run("save-and-share", { store, persist, localStorage, flush }, "board, saved") as any;
    flush();
    return [json(board), saved.open];
  };
  expect(open('{"cards":[{"id":1}],"view":"list"}')).toEqual([{ cards: [{ id: 1 }], view: "list" }, true]);
  expect(localStorage.getItem("board")).toBe(null);
  expect(open('{"cards":"no","view":"list"}')).toEqual([{ cards: [], view: "board" }, true]);
  expect(localStorage.getItem("board")).toBe('{"cards":"no","view":"list"}');
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  const { board, saved } = run("save-and-share", { store, persist, localStorage, flush }, "board, saved") as any;
  board.view = "list";
  flush();
  expect(saved.open).toBe(false);
});

it("takes over what version 6 has saved, once", () => {
  // What persist(todos, "todos") of 6.2.1 writes
  localStorage.setItem("todos", '{"list":[{"id":"1","text":"old","done":false}],"title":"mine"}');
  const { todos } = run("saved-data", { persist, localStorage, store, flush }, "todos") as {
    todos: { list: { id: string; text: string; done: boolean }[]; title: string };
  };
  flush();
  expect(localStorage.getItem("todos")).toBe(null);
  todos.list[0].done = true;
  flush();

  const { todos: later } = run("saved-data", { persist, localStorage, store, flush }, "todos") as {
    todos: { list: { id: string; text: string; done: boolean }[]; title: string };
  };
  expect(json(later)).toEqual({ list: [{ id: "1", text: "old", done: true }], title: "mine" });
});

it("keeps the old key when the new save cannot be written, and drops keys named in jods.gone", () => {
  localStorage.setItem("todos", '{"list":[],"title":"mine","extra":1,"jods.gone":null}');
  const { todos: kept } = run("saved-data", { persist, localStorage, store, flush }, "todos") as {
    todos: { list: unknown[]; title: string; extra?: number };
  };
  expect(json(kept)).toEqual({ list: [], title: "mine", extra: 1 });
  expect(localStorage.getItem("todos")).toBe(null);

  localStorage.clear();
  localStorage.setItem("todos", '{"list":[],"title":"mine","extra":1,"jods.gone":{"extra":true}}');
  const { todos } = run("saved-data", { persist, localStorage, store, flush }, "todos") as {
    todos: { list: unknown[]; title: string; extra?: number };
  };
  expect(json(todos)).toEqual({ list: [], title: "mine" });
  expect(localStorage.getItem("todos")).toBe(null);

  localStorage.clear();
  localStorage.setItem("todos", '{"list":[{"id":"1","text":"old","done":false}],"title":"mine"}');
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  run("saved-data", { persist, localStorage, store, flush }, "todos");
  expect(localStorage.getItem("todos")).toBe('{"list":[{"id":"1","text":"old","done":false}],"title":"mine"}');
});

it("skips a nested jods.gone entry for a missing field", () => {
  localStorage.setItem("board", '{"cards":[],"view":"list","keep":1,"jods.gone":{"missing":{"nested":true},"keep":true}}');
  const { board } = run("save-and-share", { store, persist, localStorage, flush }, "board") as {
    board: { cards: unknown[]; view: string; keep?: number };
  };
  flush();
  expect(json(board)).toEqual({ cards: [], view: "list" });
  expect(localStorage.getItem("board")).toBe(null);

  localStorage.clear();
  localStorage.setItem("todos", '{"list":[],"title":"mine","extra":1,"jods.gone":{"missing":{"nested":true},"extra":true}}');
  const { todos } = run("saved-data", { persist, localStorage, store, flush }, "todos") as {
    todos: { list: unknown[]; title: string; extra?: number };
  };
  expect(json(todos)).toEqual({ list: [], title: "mine" });
  expect(localStorage.getItem("todos")).toBe(null);
});

it("does what the table of changes without an error says", () => {
  const todos = store({ count: 0, list: [1, 2] }), seen: number[] = [];
  const stop = onUpdate(todos, () => seen.push(todos.count));
  todos.count = 1;
  expect(seen).toEqual([0]);
  flush();
  expect(seen).toEqual([0, 1]);
  todos.count = 2;
  stop();
  flush();
  expect(seen).toEqual([0, 1]);

  const said = vi.spyOn(console, "error").mockImplementation(() => {});
  onUpdate(todos, () => {
    if (todos.count === 3) throw new Error("oh");
  });
  onUpdate(todos, () => seen.push(todos.count));
  todos.count = 3; // throws nothing
  flush();
  expect(said).toHaveBeenCalledTimes(1);
  expect(seen).toEqual([0, 1, 2, 3]);

  let first = 0;
  onUpdate(todos, () => void (first += todos.list[0]));
  todos.list[1] = 9;
  flush();
  expect(first).toBe(2);
});

it("says what an element no longer follows", () => {
  const todos = store({ count: 0 });
  let ready = false;
  class Before extends JodsElement {
    store = todos;
    render() {
      return ready ? html`${todos.count}` : null;
    }
  }
  const el = mount(Before);
  ready = true;
  todos.count = 1;
  flush();
  expect(el.textContent).toBe("");
  el.update();
  flush();
  expect(el.textContent).toBe("1");
});

it("takes over the HTML of the server without an option", () => {
  const todos = store({ count: 0 });
  class Count extends JodsElement {
    render() {
      return adopt`<b @click=${() => todos.count++}>${todos.count}</b>`;
    }
  }
  const el = mount(Count, "<b>0</b>");
  const b = el.querySelector("b")!;
  b.click();
  flush();
  expect(el.querySelector("b")).toBe(b);
  expect(b.textContent).toBe("1");
});
