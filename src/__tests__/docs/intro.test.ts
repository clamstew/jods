import { readFileSync } from "node:fs";
import { beforeEach, expect, it, vi } from "vitest";
import { computed, json, onUpdate, store, flush } from "../../index";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { persist } from "../../live";

const pages = [
  "docs/docs/intro.md",
  "docs/i18n/es/docusaurus-plugin-content-docs/current/intro.md",
  "docs/i18n/fr/docusaurus-plugin-content-docs/current/intro.md",
];
const snippets = (path: string) =>
  Array.from(readFileSync(path, "utf8").matchAll(/```js\n([\s\S]*?)```/g), (found) => found[1]);
const run = (code: string, names: Record<string, unknown>, back = "") =>
  new Function(...Object.keys(names), `${code.replace(/^import .*\n/gm, "")}\nreturn { ${back} };`)(...Object.values(names));

beforeEach(() => localStorage.clear());

it("the three languages show the same introduction snippets", () => {
  const english = snippets(pages[0]);
  for (const path of pages.slice(1)) expect(snippets(path), path).toEqual(english);
});

// The examples in docs/docs/intro.md, in order. The code comes from the page.
it("the introduction works as written", async () => {
  const [app, values, more] = snippets(pages[0]);
  const { todos, todosHistory } = run(
    app,
    { computed, store, JodsElement, html, history, persist },
    "todos, todosHistory",
  ) as { todos: any; todosHistory: any };
  const el = document.createElement("todo-app");
  document.body.append(el);
  flush();
  expect(el.querySelector("p")!.textContent).toBe("0 left");

  const field = el.querySelector("input")!;
  field.value = "milk";
  field.dispatchEvent(new Event("input"));
  field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
  flush();
  expect(el.querySelector("li")!.textContent).toContain("milk");
  expect(el.querySelector("p")!.textContent).toBe("1 left");
  const undo = Array.from(el.querySelectorAll("button")).find((button) => button.textContent === "Undo")!;
  expect(undo.disabled).toBe(false);
  undo.click();
  flush();
  expect(el.querySelector("li")).toBeNull();
  expect(el.querySelector("p")!.textContent).toBe("0 left");

  run(values, { todos });
  flush();
  expect(todos.left).toBe(0);
  expect(el.querySelector("p")!.textContent).toBe("0 left");
  expect(json(todos).left).toBe(0);

  const log = vi.fn();
  const logged = more.replace("console.log(todos.left)", "log(todos.left)");
  run(logged, { json, onUpdate, todos, log });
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
