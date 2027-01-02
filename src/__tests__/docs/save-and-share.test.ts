import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, flush, json, onUpdate, store, type Store } from "../../index";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { persist, sync } from "../../live";
import { persist as keep, serve } from "../../live/server";

// docs/docs/guides/save-and-share.md. The code comes from the page, so the two stay together.
const page = readFileSync("docs/docs/guides/save-and-share.md", "utf8");
const block = (heading: string, n = 0) =>
  Array.from(page.split(`{#${heading}}`)[1].split("\n## ")[0].matchAll(/```js\n([\s\S]*?)```/g), (found) => found[1])[n].replace(/^import .*\n/gm, "");
const run = (code: string, names: Record<string, unknown>, back = "") =>
  new Function(...Object.keys(names), `${code}\nreturn { ${back} };`)(...Object.values(names));

/** Two ends of a connection. What one sends arrives at the other one a moment later. */
function wire() {
  const end = () => {
    const on: Record<string, ((event: any) => void)[]> = { message: [], open: [], close: [] };
    return {
      readyState: 1,
      other: undefined as any,
      on,
      addEventListener: (type: string, fn: (event: any) => void) => void on[type].push(fn),
      send(text: string) {
        queueMicrotask(() => this.other.readyState === 1 && this.other.on.message.forEach((fn: any) => fn({ data: text })));
      },
      close() {
        for (const side of [this, this.other]) {
          if (side.readyState === 3) continue;
          side.readyState = 3;
          side.on.close.forEach((fn: any) => fn({}));
        }
      },
    };
  };
  const a = end(), b = end();
  a.other = b;
  b.other = a;
  return [a, b] as const;
}
const settle = async () => {
  for (let i = 0; i < 20; i++) {
    flush();
    await Promise.resolve();
  }
};

type Todo = { id: string; text: string; done: boolean };
let dir: string, stops: (() => void)[] = [], sockets: ReturnType<typeof wire>[number][] = [];
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "share-"))));
afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  sockets = [];
  rmSync(dir, { recursive: true });
  document.body.textContent = "";
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
/** `persist()` of the server, with its files in a folder of this test. */
const inDir = (list: Store<any>, name: string) => keep(list, join(dir, name));

/** `to` gets the server's end of each new connection. */
function person<T extends object>(first: T, to: (socket: any) => void) {
  const data = store(first), mine = history(data as any);
  const link = sync(data, () => {
    const [a, b] = wire();
    sockets.push(a);
    to(b);
    return a as any;
  });
  stops.push(link);
  return { data, mine, link };
}
const cut = () => sockets.splice(0).forEach((socket) => socket.close());
const online = () => void window.dispatchEvent(new Event("online"));

describe("on this device, with jods/live", () => {
  const isLive = true;
  const start = () => run(block("on-this-device"), { store, persist }, "settings").settings;

  it("is still dark after a reload, and a key that is new in the code stays", () => {
    start();
    flush();
    const next = store({ theme: "light", size: 16, sound: true });
    persist(next, "settings");
    expect(json(next)).toEqual({ theme: "dark", size: 16, sound: true });
  });

  it("a key that the code begins with stays away after delete, and null stays", () => {
    const old = store<any>({ a: 1, b: 1 });
    persist(old, "gone");
    delete old.a;
    old.b = null;
    flush();
    const next = store<any>({ a: 1, b: 1 });
    persist(next, "gone");
    expect(json(next)).toEqual({ b: null });
  });

  it.runIf(!isLive)("is JSON that you can read and write, and nothing is there before the first change", () => {
    persist(store({ theme: "light", size: 16 }), "settings");
    flush();
    expect(localStorage.settings).toBe(undefined);
    start();
    flush();
    expect(JSON.parse(localStorage.settings)).toEqual({ theme: "dark", size: 16 }); // all of it
    localStorage.settings = JSON.stringify({ theme: "blue" });
    const next = store({ theme: "light", size: 16 });
    persist(next, "settings");
    expect(json(next)).toEqual({ theme: "blue", size: 16 });
  });

  it("what was saved counts, also when the next page begins in the same millisecond", () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.now());
    for (let i = 0; i < 20; i++) {
      const [before, after] = ["before", "after"].map((name) => store({ name }));
      persist(before, "same" + i);
      if (!isLive) before.name = "changed";
      flush();
      persist(after, "same" + i);
      expect(after.name).toBe(isLive ? "before" : "changed");
    }
  });

  it("does not save computed values and functions", () => {
    const list = store({ todos: ["a"], count: computed((): number => list.todos.length), hello: () => 1 });
    persist(list, "calc");
    list.todos.push("b");
    flush();
    const other = store({ todos: [] as string[] }) as any;
    persist(other, "calc");
    expect(json(other)).toEqual({ todos: ["a", "b"] });
  });

  it.runIf(isLive)("a start value of the code is saved at the first visit: a new one in the code does not reach who was here", () => {
    persist(store({ size: 16 }), "size"); // looks, and changes nothing
    const next = store({ size: 20 });
    persist(next, "size");
    expect(next.size).toBe(16);
    const other = store({ size: 20 });
    persist(other, "nobody was here");
    expect(other.size).toBe(20);
  });

  it("a date comes back as text", () => {
    const list = store({ due: "" as unknown });
    persist(list, "date");
    list.due = new Date(0);
    flush();
    const next = store({ due: "" as unknown });
    persist(next, "date");
    expect(next.due).toBe("1970-01-01T00:00:00.000Z");
  });

  it("saves what was changed right before the end, and nothing after it", () => {
    const list = store({ n: 0, m: 0 }), end = persist(list, "end");
    list.n = 1;
    end();
    list.m = 1;
    flush();
    const next = store({ n: 0, m: 0 });
    persist(next, "end");
    expect(json(next)).toEqual({ n: 1, m: 0 });
  });

  it("what is in another store is not saved", () => {
    const { board, view } = run(block("on-this-device", 1), { store, persist }, "board, view");
    board.cards.push({ id: "a" });
    view.filter = "secret";
    flush();
    const all = JSON.stringify({ ...localStorage });
    expect([all.includes("cards"), all.includes("secret")]).toEqual([true, false]);
  });

  it("changes old data after persist()", () => {
    const old = store({ size: "" });
    persist(old, "settings");
    old.size = "16px";
    flush();
    for (let i = 0; i < 2; i++) {
      const settings = store({ size: 12 });
      run(block("on-this-device", 3), { persist, settings });
      expect(settings.size).toBe(16);
      flush();
    }
  });

  it("a list that an older app saved as something else is a list again, and damaged live data is kept until something changes", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const line = page.match(/`(if \(!Array[^`]*)`/)![1];
    const old = store<any>({ cards: [] });
    persist(old, "board");
    old.cards = "a, b";
    flush();
    for (let i = 0; i < 2; i++) {
      const board = store({ cards: [] as string[] });
      persist(board, "board");
      expect(board.cards).toEqual(i ? ["c"] : "a, b"); // so your code can still take it over
      run(line, { board });
      if (!i) board.cards.push("c");
      flush();
    }
    const liveKey = Object.keys(localStorage).find((key) => key.startsWith("jods:") && key.endsWith("/board"))!;
    const cut = localStorage.getItem(liveKey)!.slice(0, 9);
    localStorage.setItem(liveKey, cut);
    const board = store({ cards: ["start"] });
    persist(board, "board");
    expect(board.cards).toEqual(["start"]);
    expect(localStorage.getItem(liveKey)).toBe(cut);
    expect(localStorage.getItem("board.backup")).toBe(cut);
  });

  it("sign out: nothing is written between taking the keys out and the end of the page", () => {
    const list = store({ secret: "" });
    persist(list, "settings");
    list.secret = "mine";
    flush();
    localStorage.setItem("keep", "yes");
    localStorage.setItem("settings.backup", "mine");
    run(block("on-this-device", 5), { localStorage, location: { reload() {} } });
    expect(localStorage.getItem("signed-out")).toBeTruthy();
    expect(localStorage.getItem("settings.backup")).toBe(null);
    for (const type of ["pagehide", "beforeunload"]) window.dispatchEvent(new Event(type));
    document.dispatchEvent(new Event("visibilitychange"));
    flush();
    expect(Object.keys(localStorage).filter((key) => key.startsWith("jods:") && key.endsWith("/settings"))).toEqual([]);
    expect(localStorage.getItem("keep")).toBe("yes");
  });

  it("sign out: the other tabs reload, and not when something else is saved or taken out", () => {
    const reload = vi.fn(), on: any = {};
    run(block("on-this-device", 6), { addEventListener: (type: string, fn: any) => (on[type] = fn), location: { reload } });
    for (const key of ["settings", "jods:abc/other", "jods:abc/settings"]) on.storage(new StorageEvent("storage", { key, newValue: null }));
    expect(reload).not.toHaveBeenCalled();
    on.storage(new StorageEvent("storage", { key: "signed-out", newValue: "1" }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("sign out: a second sign-out writes a new value, so the other tab hears it", () => {
    const reload = vi.fn(), on: any = {};
    run(block("on-this-device", 6), { addEventListener: (type: string, fn: any) => (on[type] = fn), location: { reload } });
    const hear = (oldValue: string | null) => {
      const newValue = localStorage.getItem("signed-out");
      if (newValue !== oldValue) on.storage(new StorageEvent("storage", { key: "signed-out", oldValue, newValue }));
    };
    run(block("on-this-device", 5), { localStorage, location: { reload() {} } });
    hear(null);
    const first = localStorage.getItem("signed-out");
    run(block("on-this-device", 5), { localStorage, location: { reload() {} } });
    hear(first);
    expect(localStorage.getItem("signed-out")).not.toBe(first);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("uses sessionStorage when it gets it", () => {
    const draft = store({ text: "" });
    persist(draft, "draft", sessionStorage);
    draft.text = "hi";
    flush();
    expect([sessionStorage.length > 0, localStorage.length]).toEqual([true, 0]);
  });

  it("shows that nothing can be saved, until it can", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const board = store({ cards: [] as string[] });
    const [first, inRender] = block("on-this-device", 2).split("// in render():");
    const { device } = run(first, { board, persist }, "device");
    class Page extends JodsElement {
      render() {
        return new Function("html", "device", "return " + inRender.trim())(html, device);
      }
    }
    Page.define(isLive ? "x-not-shared" : "x-not-saved");
    const el = document.body.appendChild(document.createElement(isLive ? "x-not-shared" : "x-not-saved"));
    flush();
    expect(el.textContent).toBe("");
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    board.cards.push("a");
    flush();
    expect(el.textContent).toBe("Not saved on this device");
    full.mockRestore();
    board.cards.push("b");
    flush();
    expect(el.textContent).toBe("");
    device();
  });

  it("goes on when the storage is full, and says so", () => {
    const said = ["error", "warn"].map((how) => vi.spyOn(console, how as "error").mockImplementation(() => {}));
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const settings = start();
    flush();
    expect(settings.theme).toBe("dark");
    expect(said.some((fn) => fn.mock.calls.length > 0)).toBe(true);
  });
});

describe("with everybody else", () => {
  /** The server of the page, and how to connect to it. */
  const server = () => {
    let to!: (socket: any) => void;
    class WebSocketServer {
      constructor(public options: { port: number }) {}
      on = (_: string, fn: (socket: any) => void) => void (to = fn);
    }
    const { list } = run(block("with-everybody-else", 1), { store, persist: inDir, serve, WebSocketServer }, "list");
    return { list: list as { todos: Todo[] }, to: (socket: any) => to(socket) };
  };
  const empty = () => ({ todos: [] as Todo[] });
  const todo = (id: string, text = id): Todo => ({ id, text, done: false });

  it("everybody sees what a page or the server writes, and it is in the file", async () => {
    const { list, to } = server(), a = person(empty(), to), b = person(empty(), to);
    await settle();
    a.data.todos.push(todo("milk"));
    list.todos.push(todo("bread"));
    await settle();
    expect([a, b].map(({ data }) => data.todos.map(({ id }) => id).sort())).toEqual([["bread", "milk"], ["bread", "milk"]]);
    const again = store(empty());
    inDir(again, "list.jsonl");
    expect(again.todos.length).toBe(2);
  });

  it("offline: the sign says how many wait, and later they are there", async () => {
    let up = true;
    const { to } = server(), a = person(empty(), (socket) => (up ? to(socket) : socket.close())), b = person(empty(), to);
    const { OnlineSign } = run(block("with-everybody-else", 2), { JodsElement, html, server: a.link }, "OnlineSign");
    OnlineSign.define("x-online-sign");
    const sign = document.body.appendChild(new OnlineSign());
    await settle();
    expect(sign.textContent).toBe("Online");
    up = false;
    cut();
    a.data.todos.push(todo("tea"));
    await settle();
    expect(sign.textContent).toBe("Offline, 1 not sent yet");
    up = true;
    online();
    await settle();
    expect([sign.textContent, b.data.todos.length]).toEqual(["Online", 1]);
  });

  describe("two people at once", () => {
    /** Both start with this, do something without hearing of each other, and then meet. */
    const both = async (first: any, one: (data: any) => void, two: (data: any) => void) => {
      const board = store(structuredClone(first)), to = (socket: any) => void serve(board, socket);
      const a = person(structuredClone(first), to), b = person(structuredClone(first), to);
      await settle();
      one(a.data);
      two(b.data);
      await settle();
      expect(json(a.data)).toEqual(json(b.data));
      expect(json(a.data)).toEqual(json(board));
      return { a, b, now: () => json(a.data) as any };
    };
    const rows = { rows: [todo("1"), todo("2")], tags: ["x"], total: 0 };

    it("two fields of one row: both", async () => {
      const { now } = await both(rows, (s) => (s.rows[0].text = "A"), (s) => (s.rows[0].done = true));
      expect(now().rows[0]).toEqual({ id: "1", text: "A", done: true });
    });
    it("the same field: one of the two, as a whole", async () => {
      const { now } = await both(rows, (s) => (s.rows[0].text = "Ada"), (s) => (s.rows[0].text = "Ben"));
      expect(["Ada", "Ben"]).toContain(now().rows[0].text);
    });
    it("a row each: both", async () => {
      const { now } = await both(rows, (s) => s.rows.push(todo("3")), (s) => s.rows.push(todo("4")));
      expect(now().rows.map((row: Todo) => row.id).sort()).toEqual(["1", "2", "3", "4"]);
    });
    it("moved and changed: both", async () => {
      const { now } = await both(rows, (s) => s.rows.reverse(), (s) => (s.rows[0].done = true));
      expect(now().rows.map((row: Todo) => [row.id, row.done])).toEqual([["2", false], ["1", true]]);
    });
    it("deleted and changed: gone, and undo brings it back with the change", async () => {
      const { a, now } = await both(rows, (s) => s.rows.splice(0, 1), (s) => (s.rows[0].done = true));
      expect(now().rows.map((row: Todo) => row.id)).toEqual(["2"]);
      a.mine.undo();
      await settle();
      expect(now().rows.map((row: Todo) => [row.id, row.done])).toEqual([["1", true], ["2", false]]);
    });
    it("a tag each: both", async () => {
      const { now } = await both(rows, (s) => s.tags.push("a"), (s) => s.tags.push("b"));
      expect(now().tags.sort()).toEqual(["a", "b", "x"]);
    });
    it("total++ counts one, names in a list count two", async () => {
      const { now } = await both(rows, (s) => (s.total++, s.tags.push("Ada")), (s) => (s.total++, s.tags.push("Ben")));
      expect([now().total, now().tags.length]).toEqual([1, 3]);
    });
    it("undo leaves what somebody else has changed since", async () => {
      const { a, b, now } = await both(rows, (s) => (s.rows[0].text = "Ada"), () => {});
      b.data.rows[0].text = "Ben";
      await settle();
      a.mine.undo();
      await settle();
      expect(now().rows[0].text).toBe("Ben");
    });
  });
});

it("who may: a room each, and what canWrite refuses goes back", async () => {
  let to!: (socket: any, request: any) => void;
  const asked: unknown[] = [];
  const { rooms } = run(block("who-may"), {
    store, persist: inDir,
    WebSocketServer: class { on(_: string, fn: typeof to) { to = fn; } },
    whoIs: (request: any) => request.user,
    serve: (board: any, socket: any, options: any) =>
      serve(board, socket, { canWrite: (path, value) => (asked.push([path, value]), options.canWrite(path, value)) }),
  }, "rooms");
  const first = () => ({ tasks: [] as { id: string; title: string }[], name: "Plan" });
  const join = (user: any) => person(first(), (socket) => to(socket, { user }));
  const a = join({ team: "red" }), b = join({ team: "red" }), other = join({ team: "blue" });
  await settle();
  a.data.tasks.push({ id: "x7", title: "Milk" });
  a.data.name = "Mine";
  await settle();
  expect(rooms.get("red").tasks.length).toBe(1);
  expect(a.data.name).not.toBe("Mine");
  expect([b.data.tasks.length, b.data.name === "Mine", other.data.tasks.length]).toEqual([1, false, 0]);
  a.data.tasks[0].title = "Tea";
  await settle();
  a.data.tasks.splice(0, 1);
  await settle();
  expect(asked).toContainEqual([["tasks", "x7", "title"], "Tea"]);
  expect(asked).toContainEqual([["tasks", "x7"], undefined]);

  const nobody = wire();
  to(nobody[1], { user: undefined });
  expect(nobody[0].readyState).toBe(3);
});

describe("where the server runs", () => {
  type Socket = ReturnType<typeof wire>[number];
  const first = () => ({ todos: [] as Todo[] }), row = (id: string): Todo => ({ id, text: id, done: false });
  /** Two people share a list through this server, one of them leaves, and the other one goes on. */
  const works = async (to: (socket: any) => void) => {
    const a = person(first(), to), b = person(first(), to);
    await settle();
    a.data.todos.push(row("a"));
    await settle();
    expect(json(b.data)).toEqual({ todos: [row("a")] });
    sockets[0].close();
    b.data.todos.push(row("b"));
    await settle();
    expect([b.link.waiting, b.link.open]).toEqual([0, true]);
    return b;
  };

  it("Bun", async () => {
    const list = store(first());
    let bun!: any;
    run(block("where-it-runs"), { list, serve, Bun: { serve: (options: any) => void (bun = options) } });
    await works((end: Socket) => {
      const socket = { data: undefined as any, send: (text: string) => end.send(text), close: () => end.close() };
      expect(bun.fetch({}, { upgrade: (_: unknown, { data }: any) => ((socket.data = data), true) })).toBe(undefined);
      bun.websocket.open(socket);
      end.addEventListener("message", ({ data }) => bun.websocket.message(socket, data));
      end.addEventListener("close", () => bun.websocket.close(socket));
    });
    expect(json(list)).toEqual({ todos: [row("a"), row("b")] });
    expect(bun.fetch({}, { upgrade: () => false }).status).toBe(400);
    expect(bun.websocket.closeOnBackpressureLimit).toBe(true);
  });

  it("Deno", async () => {
    const list = store(first());
    let handle!: (request: any) => unknown;
    const Deno = { serve: (_: unknown, fn: typeof handle) => void (handle = fn), upgradeWebSocket: (socket: Socket) => ({ socket, response: "response" }) };
    run(block("where-it-runs", 1), { list, serve, Deno });
    await works((end) => expect(handle(end)).toBe("response"));
    expect(json(list)).toEqual({ todos: [row("a"), row("b")] });
  });

  it("Cloudflare: a new start has everything, and the lines do not get more and more", async () => {
    let rows: { data: string }[] = [], most = 0, end!: Socket;
    const sql = {
      exec(what: string, data?: string) {
        if (what.startsWith("DELETE")) rows = [];
        if (what.startsWith("INSERT")) most = Math.max(most, rows.push({ data: data! }));
        return { toArray: () => rows.slice() };
      },
    };
    const names = {
      store, persist: keep, serve,
      WebSocketPair: function () { return { 0: "page", 1: Object.assign(end, { accept() {} }) }; },
      Response: class { constructor(public body: unknown, public init: unknown) {} },
    };
    const { Room } = run(block("where-it-runs", 2).replace("export ", ""), names, "Room"), room = new Room({ storage: { sql } });
    const to = (at: any) => (socket: Socket) => {
      end = socket;
      expect(at.fetch().init).toEqual({ status: 101, webSocket: "page" });
    };
    const b = await works(to(room));
    for (let i = 0; i < 5100; i++) {
      room.list.todos[0].text = `Milk ${i}`;
      flush();
    }
    await settle();
    expect(most).toBe(5001);
    expect(rows.length).toBeLessThan(200);
    expect(b.data.todos[0].text).toBe("Milk 5099");
    const later = new Room({ storage: { sql } });
    expect(json(later.list)).toEqual(json(room.list));
    const c = person(first(), to(later));
    await settle();
    expect(json(c.data)).toEqual({ todos: [{ ...row("a"), text: "Milk 5099" }, row("b")] });
  });
});

// docs/docs/api-reference.md, {#live}
describe("the reference", () => {
  const first = () => ({ n: 0, by: [] as string[] });
  /** Two stores that hear of each other through these. */
  const pair = async (one: any, two: any) => {
    const a = store(first()), b = store(first());
    stops.push(sync(a, one), sync(b, two), () => [one, two].forEach((end) => end.close()));
    a.n = 5;
    b.by.push("b");
    flush();
    await vi.waitFor(() => expect([json(a), json(b)]).toEqual([{ n: 5, by: ["b"] }, { n: 5, by: ["b"] }]));
  };

  it("a BroadcastChannel", () => pair(new BroadcastChannel("board"), new BroadcastChannel("board")));

  it("a MessagePort, which hears nothing before start()", async () => {
    // Node starts it by itself. A browser does not
    const { port1, port2 } = new MessageChannel(), ports = [port1, port2].map((port) => {
      let hear: any, wait: any[] | undefined = [];
      port.addEventListener("message", (event) => (wait ? wait.push(event) : hear(event)));
      return {
        postMessage: (text: string) => port.postMessage(text),
        addEventListener: (_: string, fn: any) => void (hear = fn),
        close: () => port.close(),
        start() {
          wait?.splice(0).forEach(hear);
          wait = undefined;
        },
      };
    });
    await pair(ports[0], ports[1]);
  });

  it("a function that opens a connection, and render() and onUpdate() follow open and waiting", async () => {
    const board = store(first()), a = person(first(), (socket) => serve(board, socket)), seen: unknown[] = [];
    stops.push(onUpdate(a.link as any, () => void seen.push([a.link.open, a.link.waiting])));
    await settle();
    a.data.n = 1;
    await settle();
    expect(board.n).toBe(1);
    expect(seen[0]).toEqual([false, 0]);
    expect(seen).toContainEqual([true, 1]);
    expect(seen.at(-1)).toEqual([true, 0]);
  });

  it("something else that carries text, wrapped", async () => {
    const list = store({ n: 1 }), copy = store({ n: 0 });
    let there: any;
    // As with HTTP or Socket.io: no readyState, only send(), close() and the three events
    const wrapped = () => {
      const link = Object.assign(new EventTarget(), {
        send: (text: string) => void queueMicrotask(() => there.dispatchEvent(new MessageEvent("message", { data: text }))),
        close: () => void link.dispatchEvent(new Event("close")),
      });
      return link;
    };
    const link = sync(copy, () => {
      const here = wrapped();
      there = Object.assign(new EventTarget(), { readyState: 1, close() {}, send: (text: string) => void queueMicrotask(() => here.dispatchEvent(new MessageEvent("message", { data: text }))) });
      serve(list, there);
      queueMicrotask(() => here.dispatchEvent(new Event("open")));
      return here as any;
    });
    stops.push(link);
    await settle();
    expect([copy.n, link.open]).toEqual([1, true]);
    copy.n++;
    await settle();
    expect(list.n).toBe(2);
  });

  it("an error or a Promise in canWrite counts as no, and onError hears of it", async () => {
    const board = store(first()), errors: unknown[] = [], onError = (error: unknown) => void errors.push(String(error));
    const asked = person(first(), (socket) => serve(board, socket, { onError, canWrite: (async () => true) as any }));
    const wrong = person(first(), (socket) => serve(board, socket, { onError, canWrite: (_, value) => value.length < 9 }));
    const fine = person(first(), (socket) => serve(board, socket));
    await settle();
    asked.data.n = 1;
    await settle();
    expect(errors).toEqual(["Error: [jods] canWrite() has to answer at once. A Promise counts as no."]);
    delete (wrong.data as any).n;
    await settle();
    expect(errors[1]).toMatch("TypeError");
    fine.data.by.push("me");
    await settle();
    for (const { data } of [asked, wrong, fine, { data: board }]) expect(json(data)).toEqual({ n: 0, by: ["me"] });
  });

  it("a file that cannot be written ends the server", () => {
    expect(() => inDir(store(first()), join("no", "such", "folder"))).toThrow("ENOENT");
  });
});

it("a rule says what is allowed: what is forbidden can come in with the whole row", async () => {
  const allowed = run(`const { canWrite } = { ${block("who-may", 1).trim()}\n};`, {}, "canWrite").canWrite;
  for (const [canWrite, safe] of [[allowed, true], [(path: any[]) => path[2] !== "locked", false]] as const) {
    const first = () => ({ tasks: [{ id: "a", done: false, locked: true }] });
    const board = store(first()), a = person(first(), (socket) => serve(board, socket, { canWrite }));
    await settle();
    a.data.tasks[0].done = true;
    a.data.tasks[0].locked = false;
    await settle();
    expect(json(board)).toEqual({ tasks: [{ id: "a", done: true, locked: true }] });
    // Not from our page: somebody connects and writes the message by hand
    const [by, hand] = wire();
    serve(board, hand as any, { canWrite });
    by.send(JSON.stringify({ ops: [[Date.now() + 9, "me", ["tasks", ["a"]], { id: "a", done: true, locked: false }, 1]] }));
    await settle();
    expect(board.tasks[0].locked).toBe(safe);
    cut();
  }
});
