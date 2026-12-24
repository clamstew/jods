import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as local0 from "../persist/local";
import * as sync0 from "../sync";
import { computed, store } from "../index";

let local: typeof import("../persist-local.dev");
let sync: typeof import("../sync.dev");
let warn: any;
let stops: (() => void)[];

class Server extends EventTarget {
  readyState = 1;
  send() {}
  gives(changes: object, more = {}) {
    const data = JSON.stringify({ clientId: "other", changes, ...more });
    this.dispatchEvent(new MessageEvent("message", { data }));
  }
}

// Each hint is given once, so every test gets fresh modules
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("WebSocket", Server);
  delete (globalThis as any)[Symbol.for("jods.2w")];
  local = await import("../persist-local.dev");
  sync = await import("../sync.dev");
  localStorage.clear();
  stops = [];
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  stops.forEach((stop) => stop());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const hints = () =>
  warn.mock.calls.map((call: any[]) => call.join(" ")).filter((text: string) => text.startsWith("[jods] "));

/** Another tab saves. */
function otherTab(key: string, value: object) {
  const [oldValue, newValue] = [localStorage.getItem(key), JSON.stringify(value)];
  localStorage.setItem(key, newValue);
  window.dispatchEvent(new StorageEvent("storage", { key, oldValue, newValue, storageArea: localStorage }));
}

it("the development builds export the same names", () => {
  expect(Object.keys(local).sort()).toEqual(Object.keys(local0).sort());
  expect(Object.keys(sync).sort()).toEqual(Object.keys(sync0).sort());
});

describe("persist/local", () => {
  it.each([
    [["todos", store({ a: 1 })], 'persist(store, "todos")'],
    [[localStorage, store({ a: 1 }), { key: "mine" }], 'persist(store, "mine")'],
    [[null], 'persist(store, "jods")'],
  ])("arguments in the wrong order still throw, and the hint has the line", (args, line) => {
    const errors = [local, local0].map(({ persist }) => {
      try {
        (persist as any)(...args);
      } catch (err) {
        return String(err);
      }
    });
    expect(errors[0]).toMatch(/^TypeError/);
    expect(errors[0]).toBe(errors[1]);
    expect(hints()).toEqual([expect.stringContaining(line)]);
  });

  it("works as before, without a hint", () => {
    const s = store({ n: 0 });
    const stop = local.persist(s, "k", { debounceMs: 0 });
    s.n = 1;
    expect(JSON.parse(localStorage.getItem("k")!)).toEqual({ n: 1 });
    otherTab("k", { n: 5 });
    expect(s.n).toBe(5);
    stop();
    otherTab("k", { n: 6 });
    expect(s.n).toBe(5);
    local.persist(s)();
    local.persist(s, { key: "x" })();
    expect(hints()).toEqual([]);
  });
});

describe("persist/local and sync on one store (#430)", () => {
  function both(options?: any, saved: any = {}, socket: any = new Server()) {
    const s: any = store({ cards: 1, theme: "x" });
    stops.push(local.persist(s, { key: "board", ...saved }), sync.sync(socket, s, options));
    return { s, socket };
  }

  it("warns once, when a key has really come in both ways", () => {
    const { s, socket } = both();
    socket.gives({ cards: 2 });
    expect(hints()).toEqual([]);
    otherTab("board", { cards: 3, theme: "x" });
    expect(s.cards).toBe(3);
    expect(hints()).toEqual([
      expect.stringMatching(/store\.cards came from another tab.*persist\(localStorage, store, \{ key: "board" \}\)/),
    ]);
    socket.gives({ cards: 4 });
    otherTab("board", { cards: 5, theme: "x" });
    expect(hints()).toHaveLength(1);
  });

  it("also in the other order, and when sync() started first", () => {
    const s: any = store({ a: 1 });
    const socket: any = new Server();
    stops.push(sync.sync(socket, s), local.persist(s, "later"));
    otherTab("later", { a: 2 });
    socket.gives({ a: 1 }); // the old value
    expect(s.a).toBe(1);
    expect(hints()).toEqual([expect.stringContaining('key: "later"')]);
  });

  it("is quiet with one tab, or no server that sends", () => {
    both().socket.gives({ cards: 2 });
    both();
    otherTab("board", { cards: 9, theme: "y" });
    expect(hints()).toHaveLength(1); // the first store has both now
  });

  it("is quiet when the second way brings nothing new, or another key", () => {
    const { s, socket } = both();
    otherTab("board", { cards: 2, theme: "x" });
    socket.gives({ cards: 2 });
    socket.gives({ theme: "y" });
    socket.gives({ cards: 7 }, { prefix: "another app" });
    otherTab("something else", { theme: "z" });
    expect(s.cards).toBe(2);
    expect(hints()).toEqual([]);
  });

  it("is quiet when it cannot tell: a channel between tabs, or a filter", () => {
    const channel = Object.assign(new EventTarget(), { send() {}, gives: Server.prototype.gives });
    for (const { socket } of [both({}, {}, channel), both({ allowKeys: ["cards"] }), both({ mapFromPatch: (c: any) => c })])
      socket.gives({ cards: Math.random() });
    otherTab("board", { cards: 3, theme: "x" });
    expect(hints()).toEqual([]);
  });

  it("is quiet after either has stopped, and for syncWithBroadcastChannel()", () => {
    const { socket } = both();
    otherTab("board", { cards: 2, theme: "x" });
    stops[1]();
    socket.gives({ cards: 3 });
    const s = store({ a: 1 });
    stops.push(sync.syncWithBroadcastChannel(s, "board"), local.persist(s, "board"));
    otherTab("board", { a: 2 });
    expect(hints()).toEqual([]);
  });

  it("reads nothing for a running computed, and adds nothing to the socket", () => {
    const s: any = store({ a: 1 });
    const socket: any = new Server();
    socket.addEventListener = vi.fn(EventTarget.prototype.addEventListener);
    const counts = [local0, local].map(({ persist }, i) => {
      let runs = 0;
      const setup = computed(() => (runs++, persist(s, "k" + i)(), (i ? sync : sync0).sync(socket, s)(), 1)) as any;
      setup();
      s.b = i;
      setup();
      return [runs, socket.addEventListener.mock.calls.length];
    });
    expect(counts[1][0]).toBe(counts[0][0]);
    expect(counts[1][1]).toBe(2 * counts[0][1]);
  });
});

const root = resolve(__dirname, "../..");
describe.skipIf(!existsSync(resolve(root, "dist/sync.dev.js")))("the built package", () => {
  const code = `
    console.warn = (text) => console.log(text.slice(0, 40));
    for (const args of [["todos", store({ a: 1 })]]) try { persist(...args) } catch { console.log("threw") }
    const s = store({ a: 1 });
    globalThis.WebSocket = class extends EventTarget { readyState = 1; send() {} };
    const socket = new WebSocket();
    const stop = sync(socket, s);
    socket.dispatchEvent(Object.assign(new Event("message"), { data: '{"clientId":"x","changes":{"a":2}}' }));
    console.log(s.a);
    stop();`;
  const run = (flags: string[], source: string) =>
    execFileSync(process.execPath, [...flags, "-e", source], { cwd: root, encoding: "utf8" }).trim().split("\n");
  const names = [["store", "jods"], ["persist", "jods/persist/local"], ["sync", "jods/sync"]];
  const esm = names.map(([name, from]) => `import { ${name} } from "${from}";`).join("") + code;
  const cjs = names.map(([name, from]) => `const { ${name} } = require("${from}");`).join("") + code;

  it("gives hints with the development condition only", () => {
    for (const [kind, source] of [["module", esm], ["commonjs", cjs]]) {
      expect(run(["-C", "development", `--input-type=${kind}`], source)).toEqual([
        "[jods] persist() of jods/persist/local takes".slice(0, 40), "threw", "2",
      ]);
      expect(run([`--input-type=${kind}`], source)).toEqual(["threw", "2"]);
    }
  });
});
