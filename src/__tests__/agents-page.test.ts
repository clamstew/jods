// What USAGE.md, the page for coding agents in the package, says must be true.
import { readFileSync } from "node:fs";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed, onUpdate, store } from "..";
import { batch } from "../batch";
import { JodsElement } from "../element";
import { history } from "../history";
import { html, render } from "../html";
import { persist } from "../persist/local";

const page = readFileSync("USAGE.md", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const blocks = [...page.matchAll(/```ts\n(.*?)```/gs)].map(
  ([, block]) => block,
);
const code = blocks.join("\n");
const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));

describe("USAGE.md", () => {
  beforeEach(() => localStorage.clear());

  it("is in the package, short, and named where agents look first", () => {
    expect(pkg.files).toContain("USAGE.md");
    expect(pkg["//"]).toContain("USAGE.md");
    // It replaces two pages of this length. A new line takes the place of an old one.
    expect(page.length).toBeLessThan(4290);
    for (const entry of [
      "index",
      "element/index",
      "html/index",
      "history/index",
      "batch/index",
      "persist/local",
    ])
      expect(
        readFileSync(`src/${entry}.ts`, "utf8").slice(0, 300),
        entry,
      ).toContain("USAGE.md");
  });

  it("has examples that type-check", () => {
    const file = "src/__agents-page__.ts";
    const text = code.replace(/"jods(\/?)/g, (_, slash) =>
      slash ? '"./' : '"./index',
    );
    expect(blocks).toHaveLength(2);
    const options: ts.CompilerOptions = {
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      lib: ["lib.dom.d.ts", "lib.dom.iterable.d.ts", "lib.esnext.d.ts"],
      types: [],
    };
    const host = ts.createCompilerHost(options);
    const { getSourceFile, fileExists } = host;
    host.fileExists = (name) => name.endsWith(file) || fileExists(name);
    host.getSourceFile = (name, ...more) =>
      name.endsWith(file)
        ? ts.createSourceFile(name, text, ts.ScriptTarget.ESNext)
        : getSourceFile(name, ...more);
    const program = ts.createProgram([file], options, host);
    const errors = ts.getPreEmitDiagnostics(
      program,
      program.getSourceFile(file),
    );
    expect(
      errors.map((error) =>
        ts.flattenDiagnosticMessageText(error.messageText, "\n"),
      ),
      text,
    ).toEqual([]);
  }, 60_000);

  it("has examples that run", async () => {
    const warn = vi.spyOn(console, "warn");
    let stopSaving = () => {};
    const save = (...args: Parameters<typeof persist>) =>
      (stopSaving = persist(...args));
    const names = {
      computed,
      history,
      html,
      JodsElement,
      persist: save,
      render,
      store,
    };
    const { outputText } = ts.transpileModule(
      code.replace(/^import .*$/gm, ""),
      {
        compilerOptions: {
          target: ts.ScriptTarget.ESNext,
          module: ts.ModuleKind.ESNext,
        },
      },
    );
    document.body.innerHTML = '<div id="app"></div>';
    const app = document.querySelector("#app")!;
    const { notes, steps, form, nav } = new Function(
      ...Object.keys(names),
      `${outputText}; return { notes, steps, form, nav };`,
    )(...Object.values(names));

    // The app: type, add, tick, remove, undo
    const field = () => app.querySelector<HTMLInputElement>("form input")!;
    const button = (text: string) =>
      Array.from(app.querySelectorAll("button")).find(
        (b) => b.textContent === text,
      )!;
    expect(button("Add").disabled).toBe(true);
    field().value = "Hi";
    field().dispatchEvent(new Event("input"));
    await wait();
    expect(button("Add").disabled).toBe(false);
    app
      .querySelector("form")!
      .dispatchEvent(new Event("submit", { cancelable: true }));
    await wait();
    expect([notes.list.length, notes.open, form.text, field().value]).toEqual([
      1,
      1,
      "",
      "",
    ]);
    expect(app.querySelector("li")!.textContent).toContain("Hi");
    expect(app.querySelector("p")!.textContent).toBe("1 open");
    const tick = app.querySelector<HTMLInputElement>("li input")!;
    tick.checked = true;
    tick.dispatchEvent(new Event("change"));
    await wait();
    expect([notes.open, app.querySelector("p")]).toEqual([0, null]);
    button("Remove").click();
    await wait();
    expect(app.querySelector("li")).toBe(null);
    button("Undo").click();
    await wait();
    expect(app.querySelector("li")!.textContent).toContain("Hi");
    stopSaving();
    expect(localStorage.getItem("notes")).toContain('"Hi"');

    // The form with Save
    const edit = document.createElement("note-form") as any;
    edit.note = notes.list[0];
    document.body.append(edit);
    await wait();
    const input = edit.querySelector("input");
    expect(input.value).toBe("Hi");
    input.value = "Saved";
    edit
      .querySelector("form")
      .dispatchEvent(new Event("submit", { cancelable: true }));
    expect(notes.list[0].text).toBe("Saved");

    // The pages
    nav.page = "#help";
    expect(app.textContent).toBe("Help");
    nav.page = "#nobody-knows";
    expect(app.querySelector("notes-app")).not.toBe(null);
    steps.destroy();
    document.body.innerHTML = "";
    expect(warn).not.toHaveBeenCalled(); // jods itself has nothing to say about the code
    warn.mockRestore();
  });

  it("names methods that an element has already", () => {
    for (const name of ["remove", "focus", "click", "title", "hidden", "id"])
      expect(name in HTMLElement.prototype, name).toBe(true);
    for (const name of ["update", "root", "signal"])
      expect(name in JodsElement.prototype, name).toBe(true);
  });

  it("runs a method called remove() when it takes the element out of the page", async () => {
    let calls = 0;
    class PageRow extends JodsElement {
      remove() {
        calls++;
        super.remove();
      }
    }
    PageRow.define("page-row");
    const ui = store({ open: true });
    class PageRows extends JodsElement {
      render() {
        return html`${ui.open && html`<page-row></page-row>`}`;
      }
    }
    PageRows.define("page-rows");
    const el = document.createElement("page-rows");
    document.body.append(el);
    ui.open = false;
    await wait();
    expect(calls).toBe(1);
    el.remove();
  });

  it("store: a change is there on the next line, and a computed() outside of a store is called", () => {
    const notes = store({ list: [{ id: 1 }, { id: 2 }] });
    notes.list.push(notes.list[0]);
    notes.list = notes.list.filter((_, i) => i > 0);
    expect(JSON.stringify(notes.list)).toBe('[{"id":2},{"id":1}]');
    const total = computed(() => ({ rows: notes.list.length }));
    expect([(total as any).rows, total().rows]).toEqual([undefined, 2]);
  });

  it.each([
    ["subscribe", (s: any, fn: () => void) => s.subscribe(fn)],
    ["onUpdate", onUpdate],
  ] as const)(
    "%s() runs now, and before the next line after each write to something it read",
    (_, follow) => {
      const s = store({ a: 1, b: 1, c: 1 });
      const seen: number[] = [];
      const stop = follow(s as any, () => seen.push(s.a + s.b));
      expect(seen).toEqual([2]);
      s.a = 2;
      expect(seen).toEqual([2, 3]);
      s.a = 2;
      s.c = 2;
      expect(seen).toEqual([2, 3]);
      s.a = 3;
      s.b = 3;
      expect(seen).toEqual([2, 3, 4, 6]);
      batch(s, () => {
        s.a = 4;
        s.b = 4;
      });
      expect(seen).toEqual([2, 3, 4, 6, 8]);
      stop();
      s.a = 5;
      expect(seen).toHaveLength(5);
    },
  );

  it("html: null, false and an empty text show nothing, 0 shows", () => {
    const box = document.createElement("div");
    render(box, html`[${null}${undefined}${false}${""}${0}]`);
    expect(box.textContent).toBe("[0]");
  });

  it("element: focus, caret and typed text stay when a row with a key moves", async () => {
    const s = store({
      list: [1, 2, 3].map((id) => ({ id, text: `Row ${id}` })),
    });
    class PageMoves extends JodsElement {
      render() {
        return html`${s.list.map(
          (row) =>
            html`<input
              key=${row.id}
              .value=${row.text}
              @input=${(e) => (row.text = e.target.value)}
            />`,
        )}`;
      }
    }
    PageMoves.define("page-moves");
    const el = document.createElement("page-moves");
    document.body.append(el);
    const input = el.querySelectorAll("input")[2];
    input.focus();
    input.setRangeText("AB", 0, 0, "end");
    input.dispatchEvent(new Event("input"));
    s.list = [...s.list].reverse();
    await wait();
    expect(Array.from(el.querySelectorAll("input"), (i) => i.value)).toEqual([
      "ABRow 3",
      "Row 2",
      "Row 1",
    ]);
    expect([
      document.activeElement === input,
      el.querySelector("input") === input,
      input.selectionStart,
    ]).toEqual([true, true, 2]);
    el.remove();
  });

  it("render: after the handler, not inside it", async () => {
    const note = store({ text: "a" });
    class PageNote extends JodsElement {
      render() {
        return html`<input .value=${note.text} />
          <p>${note.text}</p>`;
      }
    }
    PageNote.define("page-note");
    const el = document.createElement("page-note") as JodsElement;
    document.body.append(el);
    const shown = () => el.querySelector("p")!.textContent;
    note.text = "b";
    expect(shown()).toBe("a");
    await wait();
    expect(shown()).toBe("b");

    // Typed, but not written into the store: the next render puts the old text back.
    el.querySelector("input")!.value = "typed";
    el.update();
    await wait();
    expect(el.querySelector("input")!.value).toBe("b");
    el.remove();
  });

  it("persist: damaged and refused data, a full storage", async () => {
    for (const [stored, validate] of [
      ["{cut", undefined],
      ['{"list":1}', (data: any) => Array.isArray(data.list)],
    ] as const) {
      localStorage.clear();
      localStorage.setItem("notes", stored);
      const notes = store({ list: [0] });
      const stop = persist(notes, "notes", { validate, debounceMs: 0 });
      expect(notes.list).toEqual([0]);
      notes.list.push(1);
      expect(localStorage.getItem("notes")).toBe('{"list":[0,1]}');
      expect(localStorage.getItem("notes.backup")).toBe(stored);
      stop();
    }
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    try {
      const notes = store({ list: [0] });
      const onError = vi.fn();
      const stop = persist(notes, "full", { debounceMs: 0, onError });
      notes.list.push(1);
      expect(notes.list).toEqual([0, 1]);
      expect(onError).toHaveBeenCalled();
      stop();
    } finally {
      Storage.prototype.setItem = setItem;
    }
  });

  it("history: one step for each write or batch(), 50 entries with the start", () => {
    const notes = store({ a: 0, b: 0 });
    const steps = history(notes);
    batch(notes, () => {
      notes.a = 1;
      notes.b = 1;
    });
    expect(steps.entries).toHaveLength(2);
    steps.undo();
    expect([notes.a, notes.b]).toEqual([0, 0]);
    for (let i = 1; i < 100; i++) notes.a = i;
    expect(steps.entries).toHaveLength(50);
    steps.destroy();
  });
});
