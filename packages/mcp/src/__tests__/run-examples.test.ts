import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";
import ts from "typescript";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { checkJodsUsage } from "../check.js";
import { JODS_VERSION } from "../constants.js";
import { EXAMPLE_TOPICS, getJodsExample } from "../examples.js";
import { planJodsSetup, type SetupAnswers } from "../setup.js";

/**
 * Every piece of code this server hands out is type-checked and run with the released
 * jods (`jods-latest`), and with the one in this repo. Snippets that need an entry or a name
 * that the released package does not export yet are checked only against jods-repo.
 * Snippets whose types need an overload the released package does not have yet are
 * type-checked only against jods-repo; they still run against both when the runtime works.
 */
const PACKAGES = ["jods-latest", "jods-repo"] as const;

/** Topics whose types are ahead of jods-latest (overload / return shape). */
const REPO_TYPES_ONLY = new Set(["ancestor"]);

const looks: SetupAnswers[] = [
  { templateStyle: "html-first" },
  { templateStyle: "smallest" },
  { templateStyle: "plain" },
  { react: true },
  { preact: true },
];
const extras: SetupAnswers[] = [{}, { persist: true }, { history: true }, { persist: true, history: true }];

const snippets: { name: string; code: string }[] = [
  ...EXAMPLE_TOPICS.map((topic) => ({ name: topic, code: getJodsExample({ topic }).code })),
  ...looks.flatMap((look) =>
    extras.map((extra) => {
      const answers = { ...look, ...extra };
      const plan = planJodsSetup({ answers });
      if (plan.mode !== "plan") throw new Error("expected a plan");
      return { name: `setup ${JSON.stringify(answers)}`, code: plan.code };
    })
  ),
];

/** True when that package has every `from "jods/..."` path, and every name that the snippet takes from "jods" itself. */
function supportedBy(jods: (typeof PACKAGES)[number], code: string): boolean {
  const { exports } = JSON.parse(readFileSync(`node_modules/${jods}/package.json`, "utf8")) as {
    exports?: Record<string, unknown>;
  };
  if (!exports) return false;
  for (const match of code.matchAll(/from "(jods(?:\/[^"]*)?)"/g)) {
    const key = match[1] === "jods" ? "." : `.${match[1].slice("jods".length)}`;
    if (!(key in exports)) return false;
    // Before jods 7.0, the one that brought jods/live, persist() and i18n() took other arguments
    if ((key === "./persist" || key === "./i18n") && !("./live" in exports)) return false;
  }
  const has = Object.keys(createRequire(import.meta.url)(jods));
  const names = [...code.matchAll(/import \{([^}]*)\} from "jods"/g)].flatMap((match) => match[1].split(",").map((name) => name.trim()));
  return names.every((name) => !name || name.startsWith("type ") || has.includes(name));
}

// Inside node_modules, so that vitest leaves the files to Node.
const dir = join(process.cwd(), "node_modules/.jods-examples");

/** The files in a snippet that has several, each after a line such as `// app/root.tsx` */
const partsOf = (code: string) => {
  const parts = code.split(/^\/\/ (app\/[\w./]+).*\n/m);
  if (parts.length === 1) return [{ path: "", code }];
  return parts.slice(1).flatMap((path, i, all) => (i % 2 ? [] : [{ path, code: all[i + 1] }]));
};

/** The snippet as a file of its own, with its own element names: a page can define each name once. */
function toFile(code: string, id: string, jods: string, path = "") {
  const classTags = [...code.matchAll(/\.define\("([\w-]+)"\)/g)].map((match) => match[1]);
  const fnTags = [...code.matchAll(/(?<!\.)define\("([\w-]+)"/g)].map((match) => match[1]);
  const nested = new Set([...code.matchAll(/<([a-z][\w-]*)\b/g)].map((match) => match[1]));
  const defined = [...new Set([...classTags, ...fnTags])];
  const tags = [...classTags, ...fnTags.filter((tag) => !nested.has(tag))];
  const text = defined
    .reduce((rest, tag) => rest.replace(new RegExp(`(["<]/?)${tag}\\b`, "g"), `$1${tag}-${id}`), code)
    .replace(/(from ")jods(?=["/])/g, `$1${jods}`);
  const jsx = /from "jods\/(?:react|preact)/.test(code);
  const preact = code.includes('"jods/preact"');
  return {
    file: join(dir, path ? `${id}/${path}` : `${id}.${jsx ? "tsx" : "ts"}`),
    text: preact ? `/** @jsxImportSource preact */\n${text}` : text,
    tags: tags.map((tag) => `${tag}-${id}`),
  };
}

const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  types: [],
};

const stub = class {
  addEventListener() {}
  removeEventListener() {}
  send() {}
  close() {}
};

const tick = () => new Promise((resolve) => setTimeout(resolve));

beforeAll(() => {
  // A console of its own: jsdom says there that it has no canvas.
  const { window } = new JSDOM("<body></body>", {
    url: "http://localhost/",
    virtualConsole: new VirtualConsole(),
  });
  for (const key of [
    "document",
    "HTMLElement",
    "customElements",
    "localStorage",
    "sessionStorage",
    "Node",
    "Event",
    "CSSStyleSheet",
    "location",
    "AbortController",
    "AbortSignal",
  ]) {
    vi.stubGlobal(key, window[key]);
  }
  vi.stubGlobal("window", window);
  vi.stubGlobal("addEventListener", window.addEventListener.bind(window));
  vi.stubGlobal("WebSocket", stub);
  vi.stubGlobal("EventSource", stub);
  vi.stubGlobal("fetch", async () => ({ ok: false, status: 404, json: async () => null, text: async () => "" }));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
});
beforeEach(() => localStorage.clear());
afterAll(() => {
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true });
  rmSync("list.jsonl", { force: true }); // the example live-server keeps its store in it
});

it("tests with the version that the examples name", () => {
  const { version } = JSON.parse(readFileSync("node_modules/jods-latest/package.json", "utf8"));
  const pinned = JSON.parse(readFileSync("package.json", "utf8")) as {
    devDependencies: { "jods-latest": string };
  };
  expect(pinned.devDependencies["jods-latest"]).toBe(`npm:jods@${version}`);
  const root = JSON.parse(readFileSync("../../package.json", "utf8")) as { version: string };
  expect(JODS_VERSION, "run: node scripts/write-version.mjs").toBe(root.version);
});

describe.each(PACKAGES)("with %s", (jods) => {
  const packageSnippets = snippets.filter(({ code }) => supportedBy(jods, code));
  const files = packageSnippets.flatMap(({ name, code }, i) =>
    partsOf(code).map((part) => ({ name, ...toFile(part.code, `${jods}-${i}`, jods, part.path) }))
  );
  beforeAll(() => files.forEach(({ file }) => mkdirSync(dirname(file), { recursive: true })));

  /** Runs every file of a snippet, and gives the exports and elements of the last one */
  async function load(name: string, run = 0) {
    let last!: Awaited<ReturnType<typeof loadFile>>;
    const own = files.filter((entry) => entry.name === name);
    own.forEach((entry) => writeFileSync(jsPath(entry.file, run), toJs(entry, run)));
    for (const entry of own) last = await loadFile(entry, run, name);
    return last;
  }

  const jsPath = (file: string, run: number) => file.replace(/\.tsx?$/, `-${run}.mjs`);
  const ownTags = ({ tags }: (typeof files)[0], run: number, value: string) =>
    tags.reduce((rest, tag) => rest.replaceAll(tag, `${tag}-${run}`), value);
  const toJs = (entry: (typeof files)[0], run: number) =>
    ts
      .transpileModule(ownTags(entry, run, entry.text), { fileName: entry.file, compilerOptions: options })
      .outputText.replace(/(from "\.[^"]+)"/g, `$1-${run}.mjs"`);

  async function loadFile(entry: (typeof files)[0], run: number, name: string) {
    const { file, tags } = entry;
    const own = (value: string) => ownTags(entry, run, value);
    const exports = await import(/* @vite-ignore */ pathToFileURL(jsPath(file, run)).href);
    const elements = tags.map((tag) => {
      const element = document.createElement(own(tag));
      // What a parent passes to these two.
      if (tag.startsWith("stock-row")) Object.assign(element, { stock: { id: "A", price: 1 } });
      if (tag.startsWith("todo-edit")) Object.assign(element, { todo: { text: "A" } });
      return element;
    });
    // The ancestor example throws unless the child sits inside the parent.
    if (name === "ancestor" && elements.length > 1) {
      elements[0].append(...elements.slice(1));
      document.body.replaceChildren(elements[0]);
    } else {
      document.body.replaceChildren(...elements);
    }
    return { exports, elements };
  }

  it.each(packageSnippets)("the checker finds nothing in $name", ({ code }) => {
    expect(checkJodsUsage({ snippet: code }).findings).toEqual([]);
  });

  it("has no type errors", () => {
    const typed = files.filter(({ name }) => jods === "jods-repo" || !REPO_TYPES_ONLY.has(name));
    for (const { file, text } of typed) writeFileSync(file, text);
    const program = ts.createProgram(typed.map(({ file }) => file), options);
    const errors = ts.getPreEmitDiagnostics(program).map(({ file, start, messageText }) => {
      const name = typed.find((entry) => entry.file === file?.fileName)?.name ?? file?.fileName;
      const line = file && start !== undefined ? file.getLineAndCharacterOfPosition(start).line + 1 : 0;
      return `${name}:${line} ${ts.flattenDiagnosticMessageText(messageText, " ")}`;
    });
    expect(errors).toEqual([]);
  }, 60_000);

  it.each(packageSnippets)("runs $name", async ({ name }) => {
    const complaints: unknown[] = [];
    const spies = (["warn", "error"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...args) => void complaints.push(args.join(" ")))
    );
    spies.push(vi.spyOn(console, "log").mockImplementation(() => {}));
    try {
      const { elements } = await load(name);
      for (const element of elements) {
        const root = element.shadowRoot ?? element;
        expect(root.childNodes.length).toBeGreaterThan(0);
        for (const button of root.querySelectorAll("button")) button.click();
        await tick();
        expect(root.textContent).not.toMatch(/\[object Object\]|undefined/);
      }
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
    expect(complaints).toEqual([]);
  });

  // The released package gets this one with its next version: see supportedBy.
  const hasApp = packageSnippets.some(({ name }) => name === "app");
  it.runIf(hasApp)("the app adds, saves, undoes, and loads again", async () => {
    const texts = (app: Element) =>
      [...app.querySelectorAll("li label")].map((label) => label.textContent!.trim());
    const button = (app: Element, text: string) =>
      [...app.querySelectorAll("button")].find((item) => item.textContent === text)!;

    const [app] = (await load("app", 1)).elements;
    const input = app.querySelector("input")!;
    input.value = "Bury acorns";
    input.dispatchEvent(new Event("input"));
    let reloads: boolean | undefined;
    document.addEventListener("submit", (event) => (reloads = !event.defaultPrevented), { once: true });
    button(app, "Add").click();
    await tick();
    expect(reloads).toBe(false);
    expect(texts(app)).toEqual(["Bury acorns"]);
    expect(input.value).toBe("");

    button(app, "Undo").click();
    await tick();
    expect(texts(app)).toEqual([]);
    expect(button(app, "Undo").disabled).toBe(true);
    button(app, "Redo").click();
    await tick();
    expect(texts(app)).toEqual(["Bury acorns"]);
    expect(JSON.stringify({ ...localStorage })).toContain("Bury acorns");

    const [again] = (await load("app", 2)).elements;
    expect(texts(again)).toEqual(["Bury acorns"]);
    expect(button(again, "Undo").disabled).toBe(true);
  });

  it("the pages follow the address, also one that nobody knows", async () => {
    const [app] = (await load("pages", 1)).elements;
    for (const [hash, title] of [["#cart", "Cart"], ["#nothing", "Home"], ["#help", "Help"], ["", "Home"]]) {
      location.hash = hash;
      await vi.waitFor(() => expect(app.querySelector("h1")!.textContent).toBe(title));
    }
  });

  it("the edit form keeps the draft until Save, and shows the store after it", async () => {
    const [, page] = (await load("edit", 1)).elements;
    const input = page.querySelector("input")!;
    expect(input.value).toBe("Try jods");
    input.value = "Ship it";
    const editor = page.firstElementChild as any;
    editor.update();
    await tick();
    expect(input.value).toBe("Ship it");
    page.querySelector("button")!.click();
    await tick();
    expect(input.value).toBe("Ship it");
    expect(editor.todo.text).toBe("Ship it");
    editor.todo.text = "From another tab";
    await tick();
    expect(input.value).toBe("From another tab");
  });
});
