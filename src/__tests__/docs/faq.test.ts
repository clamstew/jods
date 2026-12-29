import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as jods from "../../index";
import { batch } from "../../batch";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html, render } from "../../html";
import { persist as persistAny } from "../../persist";
import { persist } from "../../persist/local";
import { flush, onUpdate } from "../../index";

// People read this page as a whole, agents take one entry. So every entry must
// stand alone, stay short, and link only to places that exist.
const root = join(__dirname, "../../..");
const dirs = {
  en: "docs/docs",
  es: "docs/i18n/es/docusaurus-plugin-content-docs/current",
  fr: "docs/i18n/fr/docusaurus-plugin-content-docs/current",
};
type Entry = { id: string; question: string; answer: string; code: string[] };

const read = (dir: string, file: string) =>
  readFileSync(join(root, dir, file), "utf8");
const parse = (page: string): Entry[] =>
  page
    .split(/^(?=###? )/m)
    .filter((part) => part.startsWith("### "))
    .map((part) => {
      const [, question, id, answer] =
        /^### (.*?) \{#([\w-]+)\}\n([^]*)$/.exec(part) ?? [];
      return {
        id,
        question,
        answer: answer?.trim(),
        code: [...(answer ?? "").matchAll(/^```\w+\n([^]*?)^```/gm)].map(
          (m) => m[1],
        ),
      };
    });
const pages = Object.fromEntries(
  Object.entries(dirs).map(([lang, dir]) => [lang, parse(read(dir, "faq.md"))]),
);
const block = (id: string) =>
  pages.en.find((entry) => entry.id === id)!.code[0];

describe.each(Object.entries(dirs))(
  "questions and answers: %s",
  (lang, dir) => {
    it("has the same entries and the same code as the English page", () => {
      const code = (entry: Entry) =>
        entry.code.map((text) => text.replace(/\/\/.*/g, "//"));
      expect(pages[lang].map((entry) => entry.id)).toEqual(
        pages.en.map((entry) => entry.id),
      );
      expect(pages[lang].map(code)).toEqual(pages.en.map(code));
    });

    it("has short entries, each with its own anchor", () => {
      const ids = pages[lang].map((entry) => entry.id);
      expect(ids.length).toBeGreaterThan(50);
      expect(ids.length).toBeLessThanOrEqual(65);
      expect(new Set(ids).size).toBe(ids.length);
      // About 300 tokens. Spanish and French need more letters, code counts too.
      const max = lang === "en" ? 1200 : 1450;
      const wrong = pages[lang].filter(
        (e) => !e.question || !e.answer || e.answer.length > max,
      );
      expect(wrong.map((e) => `${e.id}: ${e.answer?.length}`)).toEqual([]);
    });

    it("links only to pages and anchors that exist", () => {
      const broken = [
        ...read(dir, "faq.md").matchAll(/\]\((\.[^)#]*)?(#[^)]+)?\)/g),
      ]
        .filter(([, path = "./faq", anchor]) => {
          const file = [`${path}.md`, path].find(
            (f) => f.endsWith(".md") && existsSync(join(root, dir, f)),
          );
          // Only anchors that are written down: others change with the language
          return !file || (anchor && !read(dir, file).includes(`{${anchor}}`));
        })
        .map(([link]) => link);
      expect(broken).toEqual([]);
    });
  },
);

it("the code compiles", () => {
  const known = `
    import { computed, json, onUpdate, store } from "jods";
    import { JodsElement } from "jods/element";
    import { html } from "jods/html";
    type Card = { id: number; title: string };
    declare const board: any, cart: any, form: any, page: any, settings: any, todo: any, todos: any, loadUser: any;
  `;
  const file = (i: number) => join(root, `src/faq-block-${i}.ts`);
  const blocks = new Map(
    pages.en
      .flatMap((entry) => entry.code)
      .map((code, i) => [file(i), `${known}\n${code}`]),
  );
  const options: ts.CompilerOptions = {
    noEmit: true,
    skipLibCheck: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    types: [],
    paths: {
      jods: [join(root, "src/index.ts")],
      "jods/*": [join(root, "src/*/index.ts")],
    },
  };
  const host = ts.createCompilerHost(options);
  const { getSourceFile, fileExists, readFile } = host;
  host.fileExists = (name) => blocks.has(name) || fileExists(name);
  host.readFile = (name) => blocks.get(name) ?? readFile(name);
  host.getSourceFile = (name, target) =>
    blocks.has(name)
      ? ts.createSourceFile(name, blocks.get(name)!, target)
      : getSourceFile(name, target);
  const program = ts.createProgram([...blocks.keys()], options, host);
  const errors = [...blocks.keys()].flatMap((name) => {
    const source = program.getSourceFile(name)!;
    return [
      ...program.getSyntacticDiagnostics(source),
      ...program.getSemanticDiagnostics(source),
    ].map(
      (d) => `${name}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`,
    );
  });
  expect(blocks.size).toBeGreaterThan(5);
  expect(errors).toEqual([]);
}, 30_000);

/** Runs a block of the page, and returns the value of `result` after it. */
function run(id: string, values: Record<string, unknown>, result: string) {
  const code = block(id).replace(/^import .*$/gm, "");
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });
  const all: Record<string, unknown> = {
    ...jods,
    batch,
    html,
    JodsElement,
    ...values,
  };
  return new Function(...Object.keys(all), `${outputText}\nreturn ${result}`)(
    ...Object.values(all),
  );
}
const paint = () => Promise.resolve();

describe("the answers are true", () => {
  afterEach(() => document.body.replaceChildren());

  it("a dropped row is one undo step", () => {
    const todos = jods.store({
      items: [1, 2, 3].map((id) => ({ id, text: `${id}` })),
    });
    const past = history(todos);
    const drop = run(
      "drag-and-drop",
      { todos },
      "(id, index) => { dragged = id; drop(index); }",
    );
    drop(1, 2);
    flush();
    expect(todos.items.map((item) => item.id)).toEqual([2, 3, 1]);
    past.undo();
    flush();
    expect(todos.items.map((item) => item.id)).toEqual([1, 2, 3]);
  });

  it("the new field gets the focus", async () => {
    const form = jods.store({ editing: false, name: "Pip" });
    run("focus-new-field", { form }, "NameField").define("faq-name-field");
    const el = document.body.appendChild(
      document.createElement("faq-name-field"),
    );
    el.querySelector("button")!.click();
    await paint();
    await paint();
    expect(document.activeElement).toBe(el.querySelector("input"));
    expect(el.querySelector("input")!.value).toBe("Pip");
  });

  it("shows something until the data is there, and stops when the element goes", async () => {
    const page = jods.store({ user: null as unknown, error: "" });
    let signal: AbortSignal | undefined;
    let ok = true;
    const fetch = async (_: string, init: RequestInit) => {
      signal = init.signal!;
      return { ok, json: async () => ({ name: "Pip" }) };
    };
    run("load-data", { page, fetch }, "UserPage").define("faq-user-page");
    const el = document.body.appendChild(
      document.createElement("faq-user-page"),
    );
    flush();
    expect(el.textContent).toBe("Loading…");
    await new Promise((done) => setTimeout(done));
    expect(el.textContent).toBe("Pip");
    el.remove();
    flush();
    expect(signal!.aborted).toBe(true);
    // An error page is not a user
    page.user = null;
    ok = false;
    document.body.append(el);
    await new Promise((done) => setTimeout(done));
    expect(el.textContent).toBe("Could not load the user");
  });

  it("a reset brings back new start values", () => {
    const { options, reset } = run("reset", {}, "{ options, reset }");
    for (let i = 0; i < 2; i++) {
      options.theme = "dark";
      options.tags.push("new");
      reset();
      expect(jods.json(options)).toEqual({ theme: "light", tags: [] });
    }
  });

  it("the pages follow the address", async () => {
    location.hash = "";
    run("pages", { location, addEventListener }, "MyApp").define("faq-my-app");
    const el = document.body.appendChild(document.createElement("faq-my-app"));
    flush();
    expect(el.querySelector("home-page")).not.toBeNull();
    location.hash = "#cart";
    window.dispatchEvent(new Event("hashchange"));
    await paint();
    expect(el.querySelector("cart-page")).not.toBeNull();
    expect(el.querySelector("home-page")).toBeNull();
  });

  it("typed text stays until it is saved, and then the field follows the store", () => {
    const settings = jods.store({ name: "Pip" });
    // The page's template at one call site, as in a component
    const template = new Function(
      "settings",
      "html",
      block("forms").replace("html`<form", "return html`<form"),
    );
    const box = document.body.appendChild(document.createElement("div"));
    render(box, template(settings, html));
    const input = box.querySelector("input")!;
    input.value = "Dewey";
    settings.name = "Other";
    render(box, template(settings, html));
    flush();
    expect(input.value).toBe("Dewey");
    box
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { cancelable: true }));
    flush();
    expect(settings.name).toBe("Dewey");
    render(box, template(settings, html));
    settings.name = "Theirs";
    render(box, template(settings, html));
    flush();
    expect(input.value).toBe("Theirs");
  });

  it("an effect that writes what it does not read ends", async () => {
    let calls = 0;
    const page = jods.store({ userId: 1, user: null as unknown });
    const loadUser = async (id: number) => (calls++, { id });
    run("runs-forever", { page, loadUser }, "0");
    await new Promise((done) => setTimeout(done, 5));
    expect([calls, page.user]).toEqual([1, { id: 1 }]);
  });

  it("50 states are kept, so 50 undos", () => {
    const counter = jods.store({ count: 0 });
    const past = history(counter);
    for (let i = 0; i < 100; i++) {
      counter.count++;
      past.flush();
    }
    let steps = 0;
    for (; past.canUndo; steps++) past.undo();
    flush();
    expect(steps).toBe(50);
  });

  it("the object that went into the store does not update the page, the one in it does", () => {
    const todos = jods.store({ items: [] as { done: boolean }[] });
    let told = 0;
    jods.onUpdate(todos, () => (todos.items.map((item) => item.done), told++));
    const item = { done: false };
    todos.items.push(item);
    const before = told;
    item.done = true;
    expect(told).toBe(before);
    todos.items.at(-1)!.done = false; // what it saw last
    expect(told).toBe(before);
    todos.items.at(-1)!.done = true;
    expect(told).toBe(before + 1);
  });

  it("an element changes the list of a store with push(), and not by assigning", () => {
    class List extends JodsElement {
      declare items: number[];
      static props = { items: [] as number[] };
    }
    List.define("faq-list");
    const todos = jods.store({ items: [1] });
    const el = document.body.appendChild(
      document.createElement("faq-list"),
    ) as List;
    el.items = todos.items;
    el.items.push(2);
    el.items = [...el.items, 3];
    flush();
    expect(jods.json(todos).items).toEqual([1, 2]);
  });

  it("a deleted nested key comes back after a reload, unless it is null or the start is empty", () => {
    const reload = (start: object, change: (colors: any) => void, full = false) => {
      localStorage.clear();
      flush();
      for (const first of [true, false]) {
        const s: any = jods.store({ colors: { ...start }, list: [1, 2] });
        const stop: any = full
          ? persistAny(localStorage, s, { key: "k" })
          : persist(s, "k");
        if (first) {
          Object.assign(s.colors, { a: 1, b: 2 });
          flush();
          change(s.colors);
          flush();
          s.list.pop();
          flush();
        }
        stop();
        flush();
        if (!first) return jods.json(s);
      }
    };
    const start = { a: 1, b: 2 };
    const drop = (colors: any) => delete colors.b;
    expect(reload(start, drop)).toEqual({ colors: { a: 1, b: 2 }, list: [1] });
    expect(reload(start, drop, true)).toEqual({ colors: { a: 1 }, list: [1] });
    expect(reload({}, drop)).toEqual({ colors: { a: 1 }, list: [1] });
    expect(reload(start, (colors) => (colors.b = null))).toEqual({
      colors: { a: 1, b: null },
      list: [1],
    });
  });

  it("two stores share an entry, and a throttle saves during a drag", () => {
    localStorage.clear();
    flush();
    vi.useFakeTimers();
    try {
      const user = jods.store({ name: "Pip" });
      const cart = jods.store({ x: 0 });
      const stop: any = persistAny(localStorage, [user, cart], {
        key: "my-app",
        throttleMs: 3000,
      });
      const lean = jods.store({ x: 0 });
      const stopLean = persist(lean, "lean");
      for (let ms = 0; ms < 3500; ms += 50) {
        cart.x = lean.x = ms;
        flush();
        vi.advanceTimersByTime(50);
      }
      expect(JSON.parse(localStorage.getItem("my-app")!)).toEqual({
        name: "Pip",
        x: expect.any(Number),
      });
      expect(localStorage.getItem("lean")).toBeNull();
      vi.advanceTimersByTime(100);
      expect(localStorage.getItem("lean")).toBe('{"x":3450}');
      stop();
      flush();
      stopLean();
      flush();
    } finally {
      vi.useRealTimers();
    }
  });

  it("a new list in a child's prop does not reach the parent", () => {
    class Child extends JodsElement {
      static props = { items: [] as string[] };
    }
    Child.define("faq-child-list");
    const cart = jods.store({ items: ["a"] });
    const child: any = document.createElement("faq-child-list");
    child.items = cart.items;
    child.items.push("b");
    flush();
    expect(cart.items).toEqual(["a", "b"]);
    child.items = ["c"];
    flush();
    expect(cart.items).toEqual(["a", "b"]);
  });

  it("a textarea shows its value, from 5.0 on also without .defaultValue", () => {
    const shown = (template: ReturnType<typeof html>) => {
      const box = document.createElement("div");
      render(box, template);
      return box.querySelector("textarea")!.value;
    };
    flush();
    expect(shown(html`<textarea value=${"Hi"}></textarea>`)).toBe("Hi");
    expect(shown(html`<textarea>${"Hi"}</textarea>`)).not.toBe("Hi");
    expect(shown(html`<textarea .defaultValue=${"Hi"}></textarea>`)).toBe("Hi");
  });

  it("a selected item is kept by its id, also after an undo", () => {
    const { list, selected } = run("selected-item", {}, "{ list, selected }");
    const past = history(list);
    const seen: string[] = [];
    onUpdate(list, () => seen.push(list.rows[0].title));
    jods.json(list);
    selected().title = "Oat milk";
    flush();
    expect(seen.at(-1)).toBe("Oat milk");
    expect(jods.json(list).rows[0].title).toBe("Oat milk");
    past.undo();
    selected().title = "Rice milk";
    flush();
    expect(list.rows[0].title).toBe("Rice milk");
    list.rows.shift();
    flush();
    expect(selected()).toBeUndefined();
  });

  it("an object in two places becomes two objects after an undo", () => {
    const list: any = jods.store({ rows: [{ title: "a" }], selected: null });
    list.selected = list.rows[0];
    const past = history(list);
    list.rows[0].title = "b";
    past.undo();
    list.selected.title = "c";
    flush();
    expect(list.rows[0].title).toBe("c");
  });

  it("an aria attribute writes true and false as text", () => {
    const box = document.createElement("div");
    render(
      box,
      html`<i aria-expanded=${false}></i
        ><b aria-expanded=${String(false)}></b>`,
    );
    flush();
    expect(
      Array.from(box.children, (el) => el.getAttribute("aria-expanded")),
    ).toEqual(["false", "false"]);
  });

  it("an undo makes new objects, and keeps a Date and a Map", () => {
    const app = jods.store({
      user: { name: "Pip" },
      due: new Date(0),
      tags: new Map([["a", 1]]),
    });
    const past = history(app);
    const user = app.user;
    app.user.name = "Ash";
    past.undo();
    user.name = "lost";
    flush();
    expect(app.user.name).toBe("lost");
    expect(app.due).toEqual(new Date(0));
    expect(app.tags).toEqual(new Map([["a", 1]]));
  });
});
