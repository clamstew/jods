// What the second review of 7.0 found about saving and sharing. Each one says what is expected, and fails at b45beecb5
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flush, json, store } from "../../index";
import { persist as small } from "../../persist";
import { persist as big } from "../../live";
import { persist as keep, serve } from "../../live/server";
import { closeAll, device, later, open as openWith } from "../helpers/device";
afterEach(() => { closeAll(); vi.restoreAllMocks(); vi.useRealTimers(); localStorage.clear(); });
const open = (d: any, start: any, how: any = small, key = "app") => openWith(d, start as any, key, how) as any;
/** This tab cannot save any more, for example because what it has is too long. The others can. */
const full = (t: any, is: boolean) => { t.storage.setItem = is ? () => { throw new Error("The quota has been exceeded"); } : t.saves; };

describe("jods/persist", () => {
  it("1 JSON with line breaks, as written by hand or from a backup: two tabs follow each other", () => {
    const d = device(), start = () => ({ a: 0, b: 0 }), error = vi.spyOn(console, "error").mockImplementation(() => {});
    d.data.set("app", JSON.stringify({ a: 1, b: 0 }, null, 2));
    const a = open(d, start()), b = open(d, start());
    b.s.b = 5; flush(); d.hear();
    expect([json(a.s), a.stop.open, error.mock.calls.length]).toEqual([{ a: 1, b: 5 }, true, 0]);
    a.s.a = 2; flush(); d.hear();
    expect([json(b.s), json(open(d, start()).s)]).toEqual([{ a: 2, b: 5 }, { a: 2, b: 5 }]);
  });
  const signOut: [string, (t: any) => void][] = [["localStorage.clear()", (t) => t.storage.clear()], ["removeItem()", (t) => t.storage.removeItem("app")]];
  it.each(signOut)("2 %s and a change in the same click: another tab does not bring back what it had written before", (_, empty) => {
    const d = device(), start = () => ({ user: null, todos: [] }) as any, a = open(d, start()), b = open(d, start());
    a.s.user = { name: "Ann" }; flush(); d.hear();
    a.s.todos.push({ id: 1 }); flush(); d.hear();
    empty(b); b.s.user = null; b.s.todos = []; flush(); d.hear();
    expect([json(a.s), json(b.s), json(open(d, start()).s)]).toEqual([start(), start(), start()]);
  });
  it("2a and the tab that has emptied it does not bring back what it had written, when another one changes something", () => {
    const d = device(), start = () => ({ theme: "auto", n: 0 }), a = open(d, start()), b = open(d, start());
    a.s.theme = "dark"; flush(); d.hear();
    b.s.theme = "light"; flush(); d.hear();
    a.storage.clear(); d.hear();
    b.s.n = 1; flush(); d.hear();
    expect([json(a.s), json(b.s)]).toEqual([{ theme: "light", n: 1 }, { theme: "light", n: 1 }]);
  });
  it("3 a page that wakes up an hour later writes nothing of the person before into what is saved now", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const d = device(), start = () => ({ user: "", todos: [] }) as any, ann = open(d, start());
    ann.s.user = "Ann"; ann.s.todos.push({ id: 1, text: "private" }); flush();
    d.tab().storage.clear();
    const bob = open(d, start()); bob.s.user = "Bob"; flush();
    vi.setSystemTime(Date.now() + 36e5);
    ann.news.length = 0; ann.back(); d.hear();
    expect([json(bob.s), json(ann.s)]).toEqual([{ user: "Bob", todos: [] }, { user: "Bob", todos: [] }]);
  });
  it("4 what one tab could not save stays on its page when another one saves for the first time", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = device(), start = () => ({ notes: [] }) as any, a = open(d, start()), b = open(d, start()); a.saves = a.storage.setItem;
    full(a, true); a.s.notes.push({ id: "photo" }); flush(); d.hear(); flush();
    b.s.notes.push({ id: "word" }); flush(); d.hear();
    expect(json(a.s).notes.map((x: any) => x.id).sort()).toEqual(["photo", "word"]);
    full(a, false); a.s.notes.push({ id: "last" }); flush(); d.hear();
    expect(json(b.s).notes.map((x: any) => x.id).sort()).toEqual(["last", "photo", "word"]);
  });
  it("5 a tab that cannot save brings back no older value of another tab", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = device(), start = () => ({ a: 0, b: 0 }), a = open(d, start()), b = open(d, start()); a.saves = a.storage.setItem;
    b.s.b = 1; flush(); d.hear();
    full(a, true); a.s.a = 1; flush(); d.hear();
    b.s.b = 2; flush(); d.hear();
    a.s.a = 2; flush(); d.hear();
    b.s.b = 3; flush(); d.hear();
    expect(json(a.s)).toEqual({ a: 2, b: 3 });
    full(a, false); a.s.a = 3; flush(); d.hear();
    expect([json(a.s), json(b.s)]).toEqual([{ a: 3, b: 3 }, { a: 3, b: 3 }]);
  });
});
describe("jods/live: a getter in an object, where the others have data", () => {
  const start = () => ({ cart: { items: [] as any[], get total() { return this.items.length; } }, note: "" });
  it("6 what is saved is there after the second page load too, with the lines of the upgrade page", () => {
    const d = device(), error = vi.spyOn(console, "error").mockImplementation(() => {});
    const before = open(d, start()); before.s.cart.items.push({ id: 1 }); before.s.note = "mine"; flush(); before.stop();
    const load = () => {
      const t = open(d, start(), big), old = t.storage.getItem("app");
      if (old) { Object.assign(t.s, JSON.parse(old)); t.storage.removeItem("app"); }
      flush();
      return t;
    };
    load().stop();
    const { s } = load();
    expect([s.cart.items.length, s.cart.total, s.note, error.mock.calls.length]).toEqual([1, 1, "mine", 0]);
  });
  it("7 a file from before the getter, and a message of a page with the older version of the app", () => {
    const folder = mkdtempSync(join(tmpdir(), "jods-")), file = join(folder, "a.jsonl"), on: any = {};
    const socket: any = { addEventListener: (type: string, fn: any) => (on[type] = fn), removeEventListener() {}, send() {}, readyState: 1 };
    try {
      const old = store({ cart: { items: [] as any[], total: 0 }, note: "" }); later(keep(old, file)); serve(old, socket);
      old.cart.items.push({ id: 1 }); old.cart.total = 1; old.note = "saved"; flush();
      const now = store(start()); later(keep(now, file)); serve(now, socket);
      expect([now.cart.items.length, now.cart.total, now.note]).toEqual([1, 1, "saved"]);
      on.message({ data: JSON.stringify({ ops: [[Date.now(), "page", ["cart", "total"], 7]] }) });
      expect(now.cart.total).toBe(1);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
  it("8 after an error while something comes in, what is changed here is still saved", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const d = device(), start = () => ({ user: { name: "" }, note: "" }), a = open(d, start(), big), b = open(d, start(), big), seen = vi.fn(); d.hear();
    window.addEventListener("error", seen); // as in a browser, the error of a listener comes here
    Object.defineProperty(a.s.user, "name", { writable: false });
    b.s.user.name = "Eva"; flush(); d.hear();
    window.removeEventListener("error", seen);
    expect(seen).toHaveBeenCalledTimes(1);
    a.s.note = "written after that"; flush(); d.hear();
    expect(json(open(d, start(), big).s).note).toBe("written after that");
  });
});
