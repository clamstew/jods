import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as html0 from "../html";
import * as local0 from "../persist/local";
import * as sync0 from "../sync";
import { computed, store } from "../index";

let html: typeof import("../html.dev");
let local: typeof import("../persist-local.dev");
let sync: typeof import("../sync.dev");
let warn: any;
let stops: (() => void)[];

// Each hint is given once, so every test gets fresh modules
beforeEach(async () => {
  vi.resetModules();
  html = await import("../html.dev");
  local = await import("../persist-local.dev");
  sync = await import("../sync.dev");
  localStorage.clear();
  stops = [];
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  stops.forEach((stop) => stop());
  vi.restoreAllMocks();
});

const hints = () =>
  warn.mock.calls.map((call: any[]) => call.join(" ")).filter((text: string) => text.startsWith("[jods] "));
const server = (more = {}): any => ({ send() {}, onmessage: null, readyState: 1, ...more });

it("the development builds export the same names", () => {
  expect(Object.keys(html).sort()).toEqual(Object.keys(html0).sort());
  expect(Object.keys(local).sort()).toEqual(Object.keys(local0).sort());
  expect(Object.keys(sync).sort()).toEqual(Object.keys(sync0).sort());
});

describe("persist/local", () => {
  it.each([
    [["todos", store({ a: 1 })], 'persist(store, "todos")'],
    [[localStorage, store({ a: 1 }), { key: "mine" }], 'persist(store, "mine")'],
    [[null], 'persist(store, "jods")'],
  ])("arguments in the wrong order still throw, and the hint has the line", (args, line) => {
    expect(() => (local.persist as any)(...args)).toThrow(TypeError);
    expect(hints()).toEqual([expect.stringContaining(line)]);
  });

  it("works as before, without a hint", () => {
    const s = store({ n: 0 });
    const stop = local.persist(s, "k", { debounceMs: 0 });
    s.n = 1;
    expect(JSON.parse(localStorage.getItem("k")!)).toEqual({ n: 1 });
    stop();
    s.n = 2;
    expect(JSON.parse(localStorage.getItem("k")!)).toEqual({ n: 1 });
    local.persist(s)();
    local.persist(s, { key: "x" })();
    expect(hints()).toEqual([]);
  });
});

describe("persist/local and sync on one store (#430)", () => {
  const both = (s: any, options: any = {}, saved: any = {}, socket = server()) => {
    stops.push(local.persist(s, { key: "board", ...saved }), sync.sync(socket, s, options));
  };

  it("warns once, with the call to use, in either order", () => {
    both(store({ a: 1 }));
    both(store({ a: 1 }));
    expect(hints()).toEqual([expect.stringMatching(/two tabs.*persist\(localStorage, store, \{ key: "board" \}\)/)]);
  });

  it("also when sync comes first", () => {
    const s = store({ a: 1 });
    stops.push(sync.sync(server(), s), local.persist(s, "later"));
    expect(hints()).toEqual([expect.stringContaining('key: "later"')]);
  });

  it("is quiet for only one of the two, two stores, or one after the other", () => {
    const [a, b, c] = [store({ a: 1 }), store({ a: 1 }), store({ a: 1 })];
    stops.push(sync.sync(server(), a), local.persist(b, "b"));
    local.persist(c, "c")();
    stops.push(sync.sync(server(), c));
    sync.sync(server(), b)(); // the only pair
    expect(hints()).toHaveLength(1);
  });

  it("is quiet when no key goes both ways, or we cannot tell", () => {
    const make = () => store({ cards: [1], theme: "x", version: 1, both: computed(() => 1) });
    both(make(), { allowKeys: ["cards"] }, { include: ["theme"] });
    both(make(), { allowPaths: ["cards.*.title"] }, { exclude: ["cards"] });
    both(make(), { sensitiveKeys: ["theme"] }, { include: ["theme"] });
    both(make(), { allowKeys: ["version"] }, { version: 2 });
    both(make(), { allowKeys: ["both"] });
    both(make(), { filter: () => false });
    both(make(), { receiveOnly: true });
    both(make(), {}, {}, server({ readyState: undefined })); // a channel between tabs, or a worker
    expect(hints()).toEqual([]);
    both(make(), { allowKeys: ["cards"] }, { exclude: ["theme"] });
    expect(hints()).toHaveLength(1);
  });
});

describe("sync() with something that has no send()", () => {
  it("a BroadcastChannel: names the call", () => {
    const channel = new BroadcastChannel("board");
    stops.push(sync.sync(channel as any, store({ a: 1 })), () => channel.close());
    expect(hints()).toEqual([expect.stringContaining('syncWithBroadcastChannel(store, "board")')]);
  });

  it("is quiet for syncWithBroadcastChannel(), also with persist/local", () => {
    const s = store({ a: 1 });
    stops.push(sync.syncWithBroadcastChannel(s, "board"), local.persist(s, "board"));
    expect(hints()).toEqual([]);
  });

  it("swapped arguments still throw", () => {
    expect(() => sync.sync(store({ a: 1 }) as any, server())).toThrow("Arguments are (socket, store)");
  });
});

describe("html", () => {
  it(".key() still fails, and the hint says where the key goes", () => {
    expect(() => (html.html`<li></li>` as any).key(1)).toThrow(TypeError);
    expect(hints()).toEqual([expect.stringContaining("html`<li key=${item.id}>")]);
  });

  it("is quiet for a normal list with keys", () => {
    const root = document.createElement("div");
    html.render(root, html.html`<ul>${[1, 2].map((n) => html.html`<li key=${n}>${n}</li>`)}</ul>`);
    expect(root.textContent).toBe("12");
    const own: any = html.html`<p></p>`;
    own.key = 3;
    expect(own.key).toBe(3);
    expect(hints()).toEqual([]);
  });
});

const root = resolve(__dirname, "../..");
describe.skipIf(!existsSync(resolve(root, "dist/sync.dev.js")))("the built package", () => {
  const code = `
    const m = new Map();
    globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
    console.warn = (text) => console.log(text.slice(0, 46));
    const s = store({ a: 1 });
    persist(s, "k")
    const stop = sync({ send() {}, onmessage: null, readyState: 1 }, s);
    try { html\`<p></p>\`.key(1) } catch { console.log("threw") }
    stop();`;
  const run = (flags: string[], source: string) =>
    execFileSync(process.execPath, [...flags, "-e", source], { cwd: root, encoding: "utf8" }).trim().split("\n");
  const names = [["store", "jods"], ["persist", "jods/persist/local"], ["sync", "jods/sync"], ["html", "jods/html"]];
  const esm = names.map(([name, from]) => `import { ${name} } from "${from}";`).join("") + code;
  const cjs = names.map(([name, from]) => `const { ${name} } = require("${from}");`).join("") + code;

  it("gives hints with the development condition only", () => {
    const expected = [
      "[jods] jods/persist/local and sync() follow th",
      "[jods] A template has no .key(). The key goes ",
      "threw",
    ].map((text) => text.slice(0, 46));
    for (const [kind, source] of [["module", esm], ["commonjs", cjs]]) {
      expect(run(["-C", "development", `--input-type=${kind}`], source)).toEqual(expected);
      expect(run([`--input-type=${kind}`], source)).toEqual(["threw"]);
    }
  });
});
