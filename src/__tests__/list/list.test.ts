/**
 * `jods/list` keyed reconcile tests.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { JodsElement, define } from "../../element";
import { h } from "../../h";
import { html, render as renderHtml } from "../../html";
import { reconcileList } from "../../list";
import { batch } from "../../batch/index";
import { flush } from "../../index";

type Item = { id: string; label: string };

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

const tick = () => new Promise<void>((r) => setTimeout(r));

let root: HTMLUListElement;

function row(item: Item, _index: number, node: HTMLLIElement | undefined) {
  const li = node ?? document.createElement("li");
  li.dataset.id = item.id;
  if (li.textContent !== item.label) li.textContent = item.label;
  return li;
}

function ids() {
  return Array.from(root.children).map((n) => (n as HTMLElement).dataset.id);
}

function nodes() {
  return Array.from(root.children) as HTMLLIElement[];
}

function paint(items: Item[]) {
  reconcileList(root, items, (item) => item.id, row);
}

beforeEach(() => {
  document.body.innerHTML = "";
  root = document.createElement("ul");
  document.body.appendChild(root);
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("jods/list", () => {
  it("reuses DOM nodes (===) on reverse, swap, move-to-front, and move-to-back", () => {
    const items: Item[] = [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
      { id: "c", label: "C" },
    ];
    paint(items);
    const [a, b, c] = nodes();

    paint([items[2], items[1], items[0]]);
    expect(nodes()).toEqual([c, b, a]);
    expect(nodes()[0]).toBe(c);
    expect(nodes()[1]).toBe(b);
    expect(nodes()[2]).toBe(a);

    paint([items[2], items[0], items[1]]);
    expect(nodes()).toEqual([c, a, b]);
    expect(nodes()[1]).toBe(a);
    expect(nodes()[2]).toBe(b);

    paint([items[1], items[2], items[0]]);
    expect(nodes()).toEqual([b, c, a]);
    expect(nodes()[0]).toBe(b);

    paint([items[2], items[0], items[1]]);
    expect(nodes()).toEqual([c, a, b]);
    expect(nodes()[2]).toBe(b);
    expect(ids()).toEqual(["c", "a", "b"]);
  });

  it("reuses DOM nodes (===) on insert at start, middle, and end", () => {
    const a = { id: "a", label: "A" };
    const b = { id: "b", label: "B" };
    const c = { id: "c", label: "C" };
    const d = { id: "d", label: "D" };
    const e = { id: "e", label: "E" };
    paint([b, d]);
    const [nb, nd] = nodes();

    paint([a, b, d]);
    expect(ids()).toEqual(["a", "b", "d"]);
    expect(nodes()[1]).toBe(nb);
    expect(nodes()[2]).toBe(nd);

    paint([a, b, c, d]);
    expect(ids()).toEqual(["a", "b", "c", "d"]);
    expect(nodes()[1]).toBe(nb);
    expect(nodes()[3]).toBe(nd);

    paint([a, b, c, d, e]);
    expect(ids()).toEqual(["a", "b", "c", "d", "e"]);
    expect(nodes()[1]).toBe(nb);
    expect(nodes()[3]).toBe(nd);
  });

  it("reuses DOM nodes (===) on delete at start, middle, and end", () => {
    const items: Item[] = [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
      { id: "c", label: "C" },
      { id: "d", label: "D" },
    ];
    paint(items);
    const [na, nb, nc, nd] = nodes();

    paint([items[1], items[2], items[3]]);
    expect(nodes()).toEqual([nb, nc, nd]);
    expect(na.parentNode).toBeNull();

    paint([items[1], items[3]]);
    expect(nodes()).toEqual([nb, nd]);
    expect(nc.parentNode).toBeNull();
    expect(nodes()[0]).toBe(nb);
    expect(nodes()[1]).toBe(nd);

    paint([items[1]]);
    expect(nodes()).toEqual([nb]);
    expect(nd.parentNode).toBeNull();
  });

  it("preserves input focus across reorder, insert, delete, and item updates", () => {
    const items: Item[] = [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
      { id: "c", label: "C" },
    ];
    const paintInputs = (list: Item[]) => {
      reconcileList(
        root,
        list,
        (item) => item.id,
        (item, _i, node: HTMLLIElement | undefined) => {
          const li = node ?? document.createElement("li");
          li.dataset.id = item.id;
          let input = li.querySelector("input");
          if (!input) {
            input = document.createElement("input");
            li.appendChild(input);
          }
          if (input.value !== item.label) input.value = item.label;
          return li;
        }
      );
    };

    paintInputs(items);
    const inputB = root.querySelector('[data-id="b"] input') as HTMLInputElement;
    inputB.focus();
    inputB.value = "B";
    inputB.setSelectionRange(1, 1);
    flush();
    expect(document.activeElement).toBe(inputB);

    paintInputs([items[2], items[1], items[0]]);
    flush();
    expect(document.activeElement).toBe(inputB);
    expect(inputB.value).toBe("B");
    expect(inputB.selectionStart).toBe(1);
    expect(root.querySelector('[data-id="b"] input')).toBe(inputB);

    paintInputs([{ id: "z", label: "Z" }, items[2], items[1], items[0]]);
    flush();
    expect(document.activeElement).toBe(inputB);
    expect(inputB.isConnected).toBe(true);

    paintInputs([{ id: "z", label: "Z" }, items[1], items[0]]);
    flush();
    expect(document.activeElement).toBe(inputB);

    paintInputs([
      { id: "z", label: "Z2" },
      { id: "b", label: "B" },
      { id: "a", label: "A2" },
    ]);
    flush();
    expect(document.activeElement).toBe(inputB);
    expect(inputB.value).toBe("B");
    expect(root.querySelector('[data-id="b"]')).toBe(inputB.parentNode);
  });

  it("handles empty-to-non-empty and non-empty-to-empty transitions", () => {
    paint([]);
    expect(root.children).toHaveLength(0);

    paint([
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ]);
    expect(ids()).toEqual(["a", "b"]);
    const [na, nb] = nodes();

    paint([]);
    expect(root.children).toHaveLength(0);
    expect(na.parentNode).toBeNull();
    expect(nb.parentNode).toBeNull();

    paint([{ id: "a", label: "A2" }]);
    expect(ids()).toEqual(["a"]);
    expect(nodes()[0]).not.toBe(na);
    expect(nodes()[0].textContent).toBe("A2");

    paint(null as unknown as Item[]);
    expect(root.children).toHaveLength(0);
  });

  it("skips duplicate and missing keys without crashing or leaking nodes", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    paint([
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ]);
    const [na, nb] = nodes();

    paint([
      { id: "a", label: "A1" },
      { id: "a", label: "DUP" },
      { id: "b", label: "B1" },
      { id: null as unknown as string, label: "nil" },
    ]);
    expect(ids()).toEqual(["a", "b"]);
    expect(nodes()).toHaveLength(2);
    expect(nodes()[0]).toBe(na);
    expect(nodes()[1]).toBe(nb);
    expect(na.textContent).toBe("A1");
    expect(nb.textContent).toBe("B1");
    expect(root.querySelectorAll("li")).toHaveLength(2);

    paint([
      { id: undefined as unknown as string, label: "gone" },
      { id: "b", label: "B2" },
    ]);
    expect(ids()).toEqual(["b"]);
    expect(nodes()[0]).toBe(nb);
    expect(na.parentNode).toBeNull();
    expect(root.children).toHaveLength(1);
    warn.mockRestore();
  });

  it("updates rows reactively inside JodsElement backed by a store", async () => {
    const s = store({
      items: [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ],
    });
    class List extends JodsElement {
      store = s;
      declare ul: HTMLUListElement;
      build(r: ParentNode) {
        this.ul = h("ul");
        r.append(this.ul);
      }
      render() {
        reconcileList(
          this.ul,
          s.items,
          (item) => item.id,
          (item, _i, node: HTMLLIElement | undefined) => {
            const li = node ?? h("li", { "data-id": item.id });
            if (li.textContent !== item.label) li.textContent = item.label;
            return li;
          }
        );
      }
    }
    define(uniqueName("list-el"), List);
    const el = new List();
    document.body.appendChild(el);
    const first = el.querySelector('[data-id="a"]');
    const second = el.querySelector('[data-id="b"]');
    flush();
    expect(el.querySelectorAll("li")).toHaveLength(2);

    s.items = [
      { id: "b", label: "B2" },
      { id: "a", label: "A2" },
      { id: "c", label: "C" },
    ];
    await tick();
    expect(
      Array.from(el.querySelectorAll("li")).map((n) => n.getAttribute("data-id"))
    ).toEqual(["b", "a", "c"]);
    expect(el.querySelector('[data-id="a"]')).toBe(first);
    expect(el.querySelector('[data-id="b"]')).toBe(second);
    expect(first!.textContent).toBe("A2");
    expect(second!.textContent).toBe("B2");
  });

  it("runs a TodoList flow: add, toggle, edit, reorder, delete", async () => {
    const todos = store({
      items: [
        { id: 1, text: "Try jods", done: false },
        { id: 2, text: "Ship list", done: false },
      ],
      draft: "",
      nextId: 3,
    });

    class TodoList extends JodsElement {
      store = todos;
      declare input: HTMLInputElement;
      declare ul: HTMLUListElement;
      build(r: ParentNode) {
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
        r.append(form, this.ul);
      }
      render() {
        if (this.input.value !== todos.draft) this.input.value = todos.draft;
        reconcileList(
          this.ul,
          todos.items,
          (item) => item.id,
          (item, _i, node: HTMLLIElement | undefined) => {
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

    define(uniqueName("todo-list"), TodoList);
    const el = new TodoList();
    document.body.appendChild(el);
    const row1 = el.querySelector('[data-id="1"]') as HTMLLIElement;
    const row2 = el.querySelector('[data-id="2"]') as HTMLLIElement;
    const edit2 = row2.querySelector("[data-edit]") as HTMLInputElement;
    edit2.focus();
    flush();
    expect(document.activeElement).toBe(edit2);

    const draft = el.querySelector("form input") as HTMLInputElement;
    draft.value = "Write docs";
    draft.dispatchEvent(new Event("input"));
    el.querySelector("form")!.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true })
    );
    await tick();
    expect(todos.items.map((t) => t.text)).toEqual([
      "Try jods",
      "Ship list",
      "Write docs",
    ]);
    expect(el.querySelector('[data-id="1"]')).toBe(row1);
    expect(el.querySelector('[data-id="2"]')).toBe(row2);
    expect(document.activeElement).toBe(edit2);

    (row1.querySelector("[data-toggle]") as HTMLInputElement).click();
    await tick();
    expect(todos.items[0].done).toBe(true);
    expect(row1.classList.contains("done")).toBe(true);
    expect(el.querySelector('[data-id="1"]')).toBe(row1);

    edit2.value = "Ship keyed list";
    edit2.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(todos.items[1].text).toBe("Ship keyed list");
    expect(document.activeElement).toBe(edit2);
    expect(el.querySelector('[data-id="2"]')).toBe(row2);

    (row2.querySelector("[data-up]") as HTMLButtonElement).click();
    await tick();
    expect(todos.items.map((t) => t.id)).toEqual([2, 1, 3]);
    expect(el.querySelector("li")).toBe(row2);
    expect(el.querySelector('[data-id="1"]')).toBe(row1);
    expect(document.activeElement).toBe(edit2);

    (row1.querySelector("[data-del]") as HTMLButtonElement).click();
    await tick();
    expect(todos.items.map((t) => t.id)).toEqual([2, 3]);
    expect(row1.parentNode).toBeNull();
    expect(el.querySelector('[data-id="2"]')).toBe(row2);
    expect(document.activeElement).toBe(edit2);
  });

  it("keeps a stable html container node while reconciling keyed rows", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const ul = document.createElement("ul");
    const view = (items: Item[]) => {
      reconcileList(ul, items, (item) => item.id, row);
      return html`<section>${ul}</section>`;
    };
    renderHtml(host, view([
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ]));
    const section = host.querySelector("section")!;
    const [na, nb] = Array.from(ul.children) as HTMLLIElement[];
    renderHtml(host, view([
      { id: "b", label: "B2" },
      { id: "a", label: "A2" },
    ]));
    flush();
    expect(host.querySelector("section")).toBe(section);
    expect(section.querySelector("ul")).toBe(ul);
    expect(ul.children[0]).toBe(nb);
    expect(ul.children[1]).toBe(na);
    expect(nb.textContent).toBe("B2");
    expect(na.textContent).toBe("A2");
  });

  it("replaces a row when render returns a different node for the same key", () => {
    paint([{ id: "a", label: "A" }]);
    const first = nodes()[0];
    reconcileList(
      root,
      [{ id: "a", label: "A2" }],
      (item) => item.id,
      (item) => {
        const li = document.createElement("li");
        li.dataset.id = item.id;
        li.textContent = item.label;
        return li;
      }
    );
    expect(nodes()).toHaveLength(1);
    expect(nodes()[0]).not.toBe(first);
    expect(first.parentNode).toBeNull();
    expect(nodes()[0].textContent).toBe("A2");
  });
});
