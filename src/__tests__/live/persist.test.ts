// persist(store, key) for an app that only saves: what is on the device, other tabs, and a storage that does not work
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, flush, json, onUpdate, store } from "../../index";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { persist } from "../../live";
import { closeAll, device, later, open } from "../helpers/device";

const key = "app";
let said: any;
beforeEach(() => {
  said = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});

const now = <T extends { s: any }>(t: T, change: (s: any) => void): T => (change(t.s), flush(), t);
const list = (): any => ({ rows: [], text: "" });
const row = (id: any, more = {}) => ({ id, t: "row " + id, ...more });

describe("what is saved", () => {
  it("is in the store before persist() returns", () => {
    const d = device();
    now(open(d, { n: 1, user: { name: "Ada", tags: ["a"] }, rows: [row(1), row(2), row(3)] }), (s) => {
      s.n = 2;
      s.user.name = "Eva";
      s.user.tags.push("b");
      s.rows.push(row(4));
      s.rows.splice(1, 1);
      s.rows.unshift(s.rows.pop());
    });
    expect(json(open(d, { n: 1, user: { name: "Ada", tags: ["a"] }, rows: [row(1), row(2), row(3)] }).s)).toEqual({ n: 2, user: { name: "Eva", tags: ["a", "b"] }, rows: [row(4), row(1), row(3)] });
  });

  it("is in localStorage, under this key", () => {
    const s = store({ n: 1 }), other = store({ n: 1 }), again = store({ n: 1 });
    later(persist(s, "one"), persist(other, "two"));
    s.n = 2;
    flush();
    later(persist(again, "one"));
    expect([again.n, other.n]).toEqual([2, 1]);
  });

  it("can be in sessionStorage", () => {
    const s = store({ n: 1 }), again = store({ n: 1 });
    later(persist(s, key, sessionStorage));
    s.n = 2;
    flush();
    later(persist(again, key, sessionStorage));
    expect(again.n).toBe(2);
    expect(localStorage.length).toBe(0);
    sessionStorage.clear();
  });

  it("counts, and not what the code begins with. A key that is new in the code stays", () => {
    const d = device();
    now(open(d, { theme: "light", ui: { size: 1 }, rows: [row(1)] }), (s) => (s.ui.size = 2));
    const { s } = open(d, { theme: "dark", ui: { size: 1, color: "red" }, rows: [row(1, { done: false })], lang: "en" });
    expect(json(s)).toEqual({ theme: "light", ui: { size: 2, color: "red" }, rows: [row(1, { done: false })], lang: "en" });
  });

  it("does not take methods or computed values away, also not in the rows of a list", () => {
    const task = (id: number, n: number) => {
      const t: any = store({ id, n, twice: computed(() => t.n * 2), up() { t.n++; } });
      return t;
    };
    const d = device(), start = () => ({ rows: [task(1, 1), task(2, 1)], sum: computed(() => 0), add() {} });
    const a = now(open(d, start()), (s) => (s.rows[0].up(), s.rows.reverse()));
    const b = open(d, start());
    expect(b.s.rows.map((x: any) => [x.id, x.n, x.twice])).toEqual([[2, 1, 2], [1, 2, 4]]);
    now(b, (s) => s.rows[1].up());
    a.hear();
    expect(a.s.rows.map((x: any) => [x.id, x.n, x.twice])).toEqual([[2, 1, 2], [1, 3, 6]]);
    expect(typeof a.s.rows[1].up).toBe("function");
    expect(d.text()).not.toContain("twice");
  });

  it("is a small line for a small change, also in a large store", () => {
    const d = device(), t = open(d, { rows: Array.from({ length: 10_000 }, (_, i) => row(i, { done: false })) }), before = d.size();
    now(t, (s) => (s.rows[5000].done = true));
    expect(before).toBeGreaterThan(300_000);
    expect(d.size() - before).toBeLessThan(200);
    expect(open(d, { rows: [] as any[] }).s.rows[5000].done).toBe(true);
  });

  it("does not grow with every change: now and then all is written anew", () => {
    const d = device(), t = open(d, { n: 0 });
    for (let i = 1; i <= 1000; i++) now(t, (s) => (s.n = i));
    expect(d.data.size).toBeLessThan(101);
    expect(open(d, { n: 0 }).s.n).toBe(1000);
  });

  it("is still written when a subscriber throws", () => {
    const d = device(), t = open(d, { n: 1 });
    onUpdate(t.s, () => {
      if (t.s.n > 1) throw Error("mine");
    });
    now(t, (s) => (s.n = 2));
    expect(said).toHaveBeenCalled();
    expect(open(d, { n: 1 }).s.n).toBe(2);
  });

  it("can be undone after a reload only from there on", () => {
    const d = device();
    now(open(d, { n: 1 }), (s) => (s.n = 2));
    const s = store({ n: 1 }), h = history(s);
    later(persist(s, key, d.tab().storage));
    flush();
    expect(h.canUndo).toBe(false);
    s.n = 3;
    flush();
    h.undo();
    flush();
    expect(s.n).toBe(2);
    expect(open(d, { n: 1 }).s.n).toBe(2);
  });

  it("ends with stop()", () => {
    const d = device(), t = open(d, { n: 1 }), other = open(d, { n: 1 });
    t.stop();
    now(t, (s) => (s.n = 2));
    other.hear();
    now(other, (s) => (s.n = 3));
    t.hear();
    t.back();
    expect([t.s.n, other.s.n, open(d, { n: 1 }).s.n]).toEqual([2, 3, 3]);
  });

  it("has what was written right before stop(), also when a component ends it as it leaves", async () => {
    const d = device(), a = open(d, { n: 1, text: "" });
    a.s.n = 2;
    a.stop();
    expect(open(d, { n: 1, text: "" }).s.n).toBe(2);

    const app = store({ open: true }), b = open(d, { n: 1, text: "" });
    class Draft extends JodsElement {
      ondisconnect() { b.stop(); }
      render() { return html`${b.s.text}`; }
    }
    class Page extends JodsElement {
      render() { return app.open ? html`<x-draft></x-draft>` : html`closed`; }
    }
    Draft.define("x-draft");
    Page.define("x-draft-page");
    const page = document.body.appendChild(document.createElement("x-draft-page"));
    await Promise.resolve();
    b.s.text = "the last words"; // "save and close"
    app.open = false;
    await Promise.resolve();
    expect(page.textContent).toBe("closed");
    expect(open(d, { n: 1, text: "" }).s.text).toBe("the last words");
    page.remove();
  });

  it("is saved once more when the same store is saved twice", () => {
    const d = device(), t = open(d, { n: 1 });
    later(persist(t.s, key, t.storage), persist(t.s, "copy", t.storage));
    now(t, (s) => (s.n = 2));
    const copy = store({ n: 1 });
    later(persist(copy, "copy", d.tab().storage));
    expect([open(d, { n: 1 }).s.n, copy.n]).toEqual([2, 2]);
  });

  it("has both changes when two stores on one page have the same key", () => {
    const d = device(), { storage } = d.tab(), a = store({ a: 1, b: 1 }), b = store({ a: 1, b: 1 });
    later(persist(a, key, storage), persist(b, key, storage));
    a.a = 2;
    flush();
    b.b = 2;
    flush();
    expect(json(open(d, { a: 1, b: 1 }).s)).toEqual({ a: 2, b: 2 });
  });
});

describe("other tabs", () => {
  it("hear of a change, and nobody is called when nothing is different", () => {
    const d = device(), a = open(d, list()), b = open(d, list()), calls = vi.fn();
    d.hear();
    onUpdate(b.s, () => calls(json(b.s)));
    d.hear();
    calls.mockClear();
    now(a, (s) => s.rows.push(row(1)));
    d.hear();
    expect(calls.mock.calls).toEqual([[{ rows: [row(1)], text: "" }]]);
  });

  it("two people change different things at the same time: both stay", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1), row(2))), b = open(d, list());
    now(a, (s) => (s.rows[0].t = "by a"));
    now(b, (s) => (s.rows[0].done = true, s.rows.push(row(3))));
    d.hear();
    const want = { rows: [row(1, { t: "by a", done: true }), row(2), row(3)], text: "" };
    expect([json(a.s), json(b.s), json(open(d, list()).s)]).toEqual([want, want, want]);
  });

  it("a row that is deleted stays deleted when another tab writes all it has", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1), row(2))), b = open(d, list());
    d.hear();
    now(a, (s) => s.rows.shift());
    for (let i = 0; i < 120; i++) now(b, (s) => (s.text = "typing " + i)); // b did not hear of it, and writes all now
    expect(open(d, list()).s.rows).toEqual([row(2)]);
    d.hear();
    expect([a.s.rows.length, b.s.rows.length]).toEqual([1, 1]);
  });

  it("a tab that opens while others are closed in between has all", () => {
    const d = device();
    for (let i = 0; i < 12; i++) {
      const t = open(d, list());
      expect(t.s.rows.length).toBe(i);
      now(t, (s) => s.rows.push(row(i)));
      t.stop();
    }
    expect(open(d, list()).s.rows.map((x: any) => x.id)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it("two tabs that open in the same millisecond, with names that begin alike: nothing goes", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    let n = 0;
    vi.spyOn(Math, "random").mockImplementation(() => 0.5 + ++n / 1e7); // the first four letters are always the same
    const d = device(), app = () => open(d, { list: [] as string[] }), one = app();
    one.s.list.push("milk");
    flush();
    one.stop();
    app().stop();
    expect(app().s.list).toEqual(["milk"]);
  });

  it("two tabs that open at the same moment with different ids in their first data show the same", () => {
    const d = device();
    let id = 0;
    const start = () => ({ rows: [row("new" + ++id)] }), a = open(d, start()), b = open(d, start());
    now(a, (s) => (s.rows[0].t = "by a"));
    now(b, (s) => (s.rows[0].done = true));
    d.hear();
    expect(json(a.s)).toEqual(json(b.s));
    expect(json(open(d, start()).s)).toEqual({ rows: [row("new1", { t: "by a", done: true })] });
  });
});

describe("what was deleted", () => {
  it("leaves the device, and the row stays away", () => {
    const d = device(), t = open(d, list());
    for (let i = 0; i < 300; i++) {
      now(t, (s) => s.rows.push(row(i, { t: "secret " + i })));
      now(t, (s) => s.rows.pop());
    }
    t.stop();
    expect(open(d, list()).s.rows).toEqual([]);
    expect(d.text()).not.toContain("secret");
  });

  it("is forgotten after 30 days, or after 999 more", () => {
    const d = device(), marks = () => d.text().split(",true],0]").length - 1;
    const some = (n: number, from = 0) => (s: any) => {
      for (let i = 0; i < n; i++) s.rows.push(row(from + i));
      flush();
      s.rows.length = 0;
    };
    now(open(d, list()), some(5)).stop();
    open(d, list()).stop();
    expect(marks()).toBe(5);
    vi.useFakeTimers({ now: Date.now() + 31 * 864e5, toFake: ["Date"] });
    try {
      open(d, list()).stop();
      expect(marks()).toBe(0);
      now(open(d, list()), some(1200)).stop();
      const t = open(d, list());
      expect(marks()).toBe(999);
      expect(t.s.rows).toEqual([]);
      now(t, some(3, 5000)).stop();
      expect(open(d, list()).s.rows).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not pile up while a page is open for long: on the device, in memory, and in time", () => {
    const d = device(), t = open(d, list()), h = history(t.s, { maxEntries: 1000 });
    now(t, (s) => s.rows.push(row("first", { more: { n: 1 } })));
    now(t, (s) => (s.rows[0].more.n = 2));
    now(t, (s) => (s.rows = []));
    for (let k = 0; k < 9; k++) {
      for (let i = 0; i < 900; i++) t.s.rows.push(row(k + "-" + i));
      flush();
      t.s.rows.length = 0;
      flush();
    }
    for (let i = 0; i < 99; i++) now(t, (s) => (s.text += "."));
    expect(d.size()).toBeLessThan(200_000);
    // undo() still knows all of it
    now(t, (s) => (s.text = ""));
    expect(open(d, list()).s.rows).toEqual([]);
    while (h.canUndo && !t.s.rows.some((x: any) => x.id === "first")) h.undo();
    flush();
    expect(t.s.rows).toEqual([row("first", { more: { n: 2 } })]);
    expect(open(d, list()).s.rows).toEqual([row("first", { more: { n: 2 } })]);
    h.redo();
    flush();
    expect([t.s.rows, open(d, list()).s.rows]).toEqual([[], []]);
    h.undo();
    h.undo();
    flush();
    expect(open(d, list()).s.rows).toEqual([row("first", { more: { n: 1 } })]);
  });

  it("stays when the row was in the data that the app begins with", () => {
    const d = device(), start = () => ({ rows: Array.from({ length: 1500 }, (_, i) => row(i)) });
    now(open(d, start()), (s) => (s.rows = s.rows.slice(1498))).stop();
    vi.useFakeTimers({ now: Date.now() + 99 * 864e5, toFake: ["Date"] });
    try {
      for (let i = 0; i < 3; i++) {
        const t = open(d, start());
        expect(t.s.rows).toEqual([row(1498), row(1499)]);
        t.stop();
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("comes back with all that was in it: here, in another tab, and in one that opened in between", () => {
    const d = device(), t = open(d, list()), h = history(t.s), old = open(d, list());
    now(t, (s) => s.rows.push(row(1, { tags: ["a"], more: { n: 1 } })));
    now(t, (s) => (s.rows[0].more.n = 2));
    d.hear();
    now(t, (s) => s.rows.pop());
    d.hear();
    const late = open(d, list()); // writes all it knows, so what was in the row is on the device no longer
    d.hear();
    expect(d.text()).not.toContain('"tags":["a"]');
    h.undo();
    flush();
    d.hear();
    const want = [row(1, { tags: ["a"], more: { n: 2 } })];
    expect([t.s.rows, old.s.rows, late.s.rows, open(d, list()).s.rows]).toEqual([want, want, want, want]);
  });
});

describe("the Back button", () => {
  it("shows what the next page saved, and keeps what is typed right after", async () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1), row(2)));
    const b = open(d, list());
    now(b, (s) => (s.rows.shift(), s.rows.push(row(3)), (s.text = "by b")));
    b.stop();
    a.news.length = 0; // not every browser tells a page that is in its cache
    await new Promise((done) => setTimeout(done, 9)); // nobody types within the same millisecond
    now(a, (s) => (s.text = "typed right after"));
    a.back();
    const want = { rows: [row(2), row(3)], text: "typed right after" };
    expect([json(a.s), json(open(d, list()).s)]).toEqual([want, want]);
  });

  it("calls nobody when nothing is different, and does not save because of it", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1))), calls = vi.fn(), before = d.text();
    onUpdate(a.s, () => calls());
    flush();
    calls.mockClear();
    a.back();
    expect(calls).not.toHaveBeenCalled();
    expect(d.text()).toBe(before);
  });
});

describe("a storage that does not work", () => {
  it("is empty again after localStorage.clear(): the next change saves everything", () => {
    const d = device(), t = now(open(d, list()), (s) => s.rows.push(row(1)));
    t.storage.clear();
    now(t, (s) => (s.text = "later"));
    expect(json(open(d, list()).s)).toEqual({ rows: [row(1)], text: "later" });
  });

  it("the same when another tab has cleared it", () => {
    const d = device(), t = now(open(d, list()), (s) => s.rows.push(row(1))), other = d.tab();
    other.storage.clear();
    d.hear();
    now(t, (s) => (s.text = "later"));
    expect(json(open(d, list()).s)).toEqual({ rows: [row(1)], text: "later" });
  });

  it("a tab that is still open gives nothing back after another one has signed out, until something is changed there", () => {
    const d = device(), b = now(open(d, list()), (s) => s.rows.push(row(1)));
    const leave = () => {
      const a = open(d, list());
      d.hear();
      expect(json(a.s)).toEqual(json(b.s));
      a.stop();
      a.storage.clear();
      const next = open(d, list());
      d.hear();
      expect(json(next.s)).toEqual(list());
      return next;
    };
    const next = leave();
    now(next, (s) => (s.text = "somebody else"));
    d.hear();
    expect(json(next.s)).toEqual({ rows: [], text: "somebody else" });
    now(b, (s) => (s.rows[0].t = "still here"));
    d.hear();
    expect(json(next.s)).toEqual({ rows: [row(1, { t: "still here" })], text: "somebody else" });
    expect(json(open(d, list()).s)).toEqual(json(next.s));
    leave(); // and once more
  });

  it("a page from the browser's cache gives nothing back either", () => {
    const d = device(), b = now(open(d, list()), (s) => s.rows.push(row(1)));
    b.storage.clear();
    const next = open(d, list());
    b.news.length = 0; // it slept
    b.back();
    d.hear();
    expect(json(next.s)).toEqual(list());
  });

  it("is full: it says so once, all goes on, and later all is saved", () => {
    const d = device(), t = open(d, list()), seen: boolean[] = [];
    later(onUpdate(t.s, () => void seen.push(t.stop.open)));
    d.limit = d.size() + 300;
    for (let i = 0; i < 20; i++) now(t, (s) => s.rows.push(row(i)));
    expect(t.s.rows.length).toBe(20);
    expect(said.mock.calls.map(([x]: any) => x)).toEqual(['[jods] "app" is not saved on this device.']);
    d.limit = Infinity;
    now(t, (s) => (s.text = "there is room again"));
    expect(json(open(d, list()).s)).toEqual(json(t.s));
    expect(seen).toEqual([true, false, true]); // who shows it hears of it, and only then
  });

  it("is not allowed: it says so once, and all goes on", () => {
    const storage = new Proxy({} as Storage, { get() { throw Error("denied"); } }), s = store({ n: 1 });
    const stop = persist(s, key, storage);
    later(stop);
    expect(stop.open).toBe(false); // the first page that is drawn can say it
    s.n = 2;
    flush();
    s.n = 3;
    flush();
    expect(s.n).toBe(3);
    expect(said.mock.calls.map(([x]: any) => x)).toEqual(['[jods] "app" is not saved on this device.']);
  });

  it.each([["nothing, as on a server", undefined], ["an empty object, as in Node 25", {}]])("there is %s: a page says so, a server does not", (_, value) => {
    vi.stubGlobal("localStorage", value);
    try {
      const s = store({ n: 1 });
      later(persist(s, key));
      s.n = 2;
      flush();
      expect(s.n).toBe(2);
      expect(said).toHaveBeenCalledTimes(1);
      vi.stubGlobal("document", undefined);
      const t = store({ n: 1 });
      later(persist(t, key));
      t.n = 2;
      flush();
      expect(said).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("is on a server, where all visitors would share it: nothing is read or written", () => {
    const before = open(device(), { n: 7 }, key).s, size = sessionStorage.length;
    vi.stubGlobal("document", undefined);
    try {
      const s = store({ n: 1 }), stop = persist(s, key, sessionStorage);
      s.n = 2;
      flush();
      stop();
      expect([before.n, s.n, sessionStorage.length, said.mock.calls.length]).toEqual([7, 2, size, 0]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("has a damaged line: it says so, and the others count", () => {
    const d = device(), t = open(d, { a: 1, b: 1 });
    now(t, (s) => (s.a = 2));
    const [, line] = [...d.data.keys()];
    now(t, (s) => (s.b = 2)).stop();
    d.data.set(line, d.data.get(line)!.slice(0, 20));
    const cut = d.data.get(line);
    const again = open(d, { a: 1, b: 1 });
    expect(json(again.s)).toEqual({ a: 1, b: 2 });
    expect(said).toHaveBeenCalledTimes(1);
    expect(d.data.get(line)).toBe(cut); // still there until something is changed
    expect(d.data.get(key + ".backup")).toBe(cut);
    again.stop();
    said.mockClear();
    expect(json(open(d, { a: 1, b: 1 }).s)).toEqual({ a: 1, b: 2 });
    expect(said).toHaveBeenCalledTimes(1); // the damaged line is still there
  });

  it("has a line with __proto__: nothing of it counts", () => {
    const d = device(), t = open(d, { a: 1 } as any), [name, text] = [...d.data][0];
    t.stop();
    d.data.set(name, text.replace('"a":1', '"a":1,"__proto__":{"bad":1}'));
    d.data.set(name.replace("jods:", "jods:0"), '{"ops":[[9,"x",["__proto__"],{"bad":1}],[9,"x",["__proto__","bad"],1]]}');
    const { s } = open(d, { a: 1 } as any);
    expect([s.bad, ({} as any).bad, Object.getPrototypeOf(json(s))]).toEqual([undefined, undefined, Object.prototype]);
  });
});
