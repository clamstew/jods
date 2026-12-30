// What AGENTS.d.ts, the page for coding agents in the package, says must be true.
import { readFileSync } from "node:fs";
import ts from "typescript";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed, store, flush, onUpdate } from "..";
import { define, JodsElement } from "../element";
import { history } from "../history";
import { html } from "../html";
import { persist, sync, type Link } from "../live";
import { persist as keep } from "../live/server";
import { persist as small } from "../persist";

const page = readFileSync("AGENTS.d.ts", "utf8");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const code = [...page.matchAll(/```ts\n(.*?)```/gs)].flatMap(([, block]) => {
  // Two blocks have a persist(). Here all of them are one file, so the first one gets another name
  const own = block.includes('"jods/persist"') ? block.replace("{ persist }", "{ persist as small }").replace("persist(look", "small(look") : block;
  return own.split("\n").map(line => line.slice(3));
});
const imports = code.filter(line => line.startsWith("import "));
const rest = code.filter(line => !line.startsWith("import "));
const wait = (ms = 0) => new Promise(done => setTimeout(done, ms));

describe("AGENTS.d.ts", () => {
  beforeEach(() => localStorage.clear());

  it("is in the package, short, and named where agents look first", () => {
    expect(pkg.files).toContain("AGENTS.d.ts");
    expect(pkg["//"]).toContain("AGENTS.d.ts");
    expect(page.length).toBeLessThan(5400);
    for (const entry of ["index", "element/index", "html/index", "history/index", "live/index", "persist/index"])
      expect(readFileSync(`src/${entry}.ts`, "utf8").slice(0, 300), entry).toContain("AGENTS.d.ts");
  });

  it("has examples that type-check", () => {
    const file = "src/__agents-page__.ts";
    const text = `${imports.join("\n").replace(/"jods(\/?)/g, (_, slash) => (slash ? '"./' : '"./index'))}
type Note = { id: string; text: string; pinned: boolean };
${rest.join("\n")}`;
    expect(imports).toHaveLength(6);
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
    host.fileExists = name => name.endsWith(file) || fileExists(name);
    host.getSourceFile = (name, ...more) =>
      name.endsWith(file) ? ts.createSourceFile(name, text, ts.ScriptTarget.ESNext) : getSourceFile(name, ...more);
    const program = ts.createProgram([file], options, host);
    const errors = ts.getPreEmitDiagnostics(program, program.getSourceFile(file));
    expect(errors.map(error => ts.flattenDiagnosticMessageText(error.messageText, "\n")), text).toEqual([]);
  }, 60_000);

  it("has examples that run", async () => {
    const sent: string[] = [], ends: (() => void)[] = [];
    const socket = (): Link => ({ readyState: 1, send: (text) => void sent.push(text), addEventListener() {}, close() {} });
    const share: typeof sync = (s, to) => {
      const stop = sync(s, to === "/live" ? socket : to);
      ends.push(stop);
      return stop;
    };
    const save: typeof persist = (s, key) => {
      const stop = persist(s, key);
      ends.push(stop);
      return stop;
    };
    const names = { computed, define, crypto: { randomUUID: () => "n1" }, history, html, JodsElement, onUpdate, persist: save, small, store, sync: share };
    const { outputText } = ts.transpileModule(rest.join("\n"), {
      compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
    });
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const { notes, notesHistory, server, stop } = new Function(...Object.keys(names), `${outputText}; return { notes, notesHistory, server, stop };`)(
      ...Object.values(names)
    );
    flush();
    notes.list.push({ id: "n2", text: "Second", pinned: true });
    notes.list[0].pinned = true;
    flush();
    const lengths = log.mock.calls.flat().filter((value) => typeof value === "number");
    log.mockRestore();
    stop();
    expect(lengths).toEqual([1, 2]); // at once, and once after both writes
    expect([notes.pinned, server.open, server.waiting]).toEqual([2, false, 2]); // "Hi" was there before sync()
    expect(sent[0]).toContain('"hi"');

    const card = document.createElement("note-card") as any;
    card.note = notes.list[0];
    document.body.append(card);
    const input = card.querySelector("input")!;
    expect(input.value).toBe("Hi");
    input.value = "Typed";
    input.dispatchEvent(new Event("input"));
    expect(notes.list[0].text).toBe("Typed");
    card.remove();
    document.body.innerHTML = '<note-count></note-count><note-tag text="new"></note-tag>';
    expect(Array.from(document.body.children, (el) => el.innerHTML.replace(/<!--.*?-->/g, ""))).toEqual(["<b>2</b>", "<i>new</i>"]);
    document.body.innerHTML = "";
    flush();
    const again = store({ list: [] as { text: string }[] });
    ends.push(persist(again, "notes"));
    expect(again.list.map((note) => note.text)).toEqual(["Typed", "Second"]);

    notesHistory.undo();
    notesHistory.undo();
    expect([notes.list.map((note: any) => note.text), notes.pinned]).toEqual([["Hi"], 0]);
    ends.forEach((end) => end());
    notesHistory.destroy();
  });

  it("names methods that an element has already", () => {
    for (const name of ["remove", "focus", "click", "title", "hidden", "id"])
      expect(name in HTMLElement.prototype, name).toBe(true);
    for (const name of ["update", "root", "signal"]) expect(name in JodsElement.prototype, name).toBe(true);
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

  it("store: a change is there on the next line, and onUpdate() runs at once", () => {
    const notes = store({ list: [{ id: 1 }, { id: 2 }] });
    let calls = 0;
    onUpdate(notes, () => calls++);
    expect(calls).toBe(1);
    notes.list.push(notes.list[0]);
    notes.list = notes.list.filter((_, i) => i > 0);
    flush();
    expect(JSON.stringify(notes.list)).toBe('[{"id":2},{"id":1}]');
  });

  it("render: after the handler, not inside it", async () => {
    const note = store({ text: "a" });
    class PageNote extends JodsElement {
      render() {
        return html`<input .value=${note.text} /><p>${note.text}</p>`;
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

  it("persist: a full storage is said once, and the page goes on", () => {
    const { setItem } = Storage.prototype, said = vi.spyOn(console, "error").mockImplementation(() => {});
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    try {
      const notes = store({ list: [0] }), stop = persist(notes, "full");
      for (const n of [1, 2]) {
        notes.list.push(n);
        flush();
      }
      expect([notes.list, said.mock.calls.length]).toEqual([[0, 1, 2], 1]);
      stop();
    } finally {
      Storage.prototype.setItem = setItem;
      said.mockRestore();
    }
  });

  it("names what jods/live/server has", () => expect([typeof keep, page.includes("serve(notes, socket, { canWrite")]).toEqual(["function", true]));

  it("history: one step for each turn, 50 steps", () => {
    const notes = store({ a: 0, b: 0 });
    const steps = history(notes);
    notes.a = 1;
    notes.b = 1;
    flush();
    expect(steps.currentIndex).toBe(1);
    steps.undo();
    flush();
    expect([notes.a, notes.b]).toEqual([0, 0]);
    for (let i = 1; i < 100; i++) {
      notes.a = i;
      steps.flush();
    }
    flush();
    expect(steps.currentIndex).toBe(50);
    steps.destroy();
  });
});
