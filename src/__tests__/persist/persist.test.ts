/** `persist()` of `jods/persist`: on one device, in several tabs, with undo, and with a storage that does not work. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { computed, flush, json, onUpdate, store } from "../../index";
import { JodsElement } from "../../element";
import { history } from "../../history";
import { html } from "../../html";
import { persist } from "../../persist";
import { closeAll, device, later, open as openWith } from "../helpers/device";

const key = "app";
let said: any;
beforeEach(() => {
  said = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  closeAll();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const open = (d: ReturnType<typeof device>, start: any, name = key) => openWith(d, start, name, persist);
const now = <T extends { s: any }>(t: T, change: (s: any) => void): T => (change(t.s), flush(), t);
const list = (): any => ({ rows: [], text: "" });
const row = (id: any, more = {}) => ({ id, t: "row " + id, ...more });
const messages = () => said.mock.calls.map(([x]: any) => x);
const broken = '[jods] "app" cannot be saved or loaded on this device.';

/** Tabs in processes of their own: each has a copy of the storage, and hears only in `meet()` what the others wrote. The last text counts. */
const apart = (count: number, start: () => any) => {
  let sent: [tab: any, text: string][] = [];
  const tabs = Array.from({ length: count }, () => {
    const t: any = { copy: null, storage: { getItem: () => t.copy, setItem: (_: string, text: string) => void sent.push([t, (t.copy = text)]) } };
    return t;
  });
  const begin = (t: any) => (Object.assign(t, { s: store(start()) }), later((t.stop = persist(t.s, key, t.storage))));
  begin(tabs[0]);
  const meet = () => {
    while (sent[0]) {
      const all = sent;
      sent = [];
      for (const t of tabs) t.copy = all.at(-1)![1];
      for (const [from, newValue] of all) for (const t of tabs) if (t !== from && t.s) {
        window.dispatchEvent(Object.defineProperty(new StorageEvent("storage", { key, newValue }), "storageArea", { value: t.storage }));
        flush();
      }
    }
  };
  meet();
  tabs.slice(1).forEach(begin);
  return { tabs, meet, copy: () => tabs[0].copy, open: () => { const s = store(start()); later(persist(s, key, { getItem: () => tabs[0].copy, setItem() {} } as any)); return s; } };
};

describe("what is saved", () => {
  it("is in the store before persist() returns", () => {
    const d = device(), start = () => ({ n: 1, user: { name: "Ada", tags: ["a"] }, rows: [row(1), row(2), row(3)] });
    now(open(d, start()), (s) => {
      s.n = 2;
      s.user.name = "Eva";
      s.user.tags.push("b");
      s.rows.push(row(4));
      s.rows.splice(1, 1);
      s.rows.unshift(s.rows.pop());
    });
    expect(json(open(d, start()).s)).toEqual({ n: 2, user: { name: "Eva", tags: ["a", "b"] }, rows: [row(4), row(1), row(3)] });
  });

  it("is JSON under this key, that everybody can read", () => {
    const s = store({ n: 1, rows: [row(1)] });
    later(persist(s, key));
    s.n = 2;
    flush();
    expect(JSON.parse(localStorage.app)).toEqual({ n: 2, rows: [row(1)] });
    expect(localStorage.length).toBe(1);
  });

  it("can be there from jods 6, or from a test that wrote it by hand", () => {
    localStorage.app = JSON.stringify({ n: 5, rows: [row(1), row(2)], version: 3 });
    const s: any = store({ n: 1, rows: [], lang: "en" });
    later(persist(s, key));
    expect(json(s)).toEqual({ n: 5, rows: [row(1), row(2)], lang: "en", version: 3 });
    s.n++;
    flush();
    expect(JSON.parse(localStorage.app)).toEqual({ n: 6, rows: [row(1), row(2)], lang: "en", version: 3 });
  });

  it("can be in sessionStorage", () => {
    const s = store({ n: 1 }), again = store({ n: 1 });
    later(persist(s, key, sessionStorage));
    s.n = 2;
    flush();
    later(persist(again, key, sessionStorage));
    expect([again.n, localStorage.length]).toEqual([2, 0]);
  });

  it("counts, and not what the code begins with. A key that is new in the code stays", () => {
    const d = device();
    now(open(d, { theme: "light", ui: { size: 1 }, rows: [row(1)] }), (s) => (s.ui.size = 2));
    const { s } = open(d, { theme: "dark", ui: { size: 1, color: "red" }, rows: [row(1, { done: false }), row(9)], lang: "en" });
    expect(json(s)).toEqual({ theme: "light", ui: { size: 2, color: "red" }, rows: [row(1)], lang: "en" }); // a row is as it was saved: rows that somebody has added do not have the new key either
  });

  it("does not take methods or computed values away, also not in the rows of a list", () => {
    const task = (id: number, n: number) => {
      const t: any = store({ id, n, twice: computed(() => t.n * 2), get next() { return this.twice.toFixed(1); }, up() { t.n++; } });
      return t;
    };
    const d = device(), start = () => ({ rows: [task(1, 1), task(2, 1)], sum: computed(() => 0), add() {} });
    const a = now(open(d, start()), (s) => (s.rows[0].up(), s.rows.reverse())), b = open(d, start());
    const see = (s: any) => s.rows.map((x: any) => [x.id, x.n, x.twice, x.next]);
    expect(see(b.s)).toEqual([[2, 1, 2, "2.0"], [1, 2, 4, "4.0"]]);
    now(b, (s) => s.rows[1].up());
    a.hear();
    expect(see(a.s)).toEqual([[2, 1, 2, "2.0"], [1, 3, 6, "6.0"]]);
    expect([typeof a.s.rows[1].up, typeof a.s.add, messages()]).toEqual(["function", "function", []]);
  });

  it("is only written after a change: not at the first visit, and not because a getter gives something else each time", () => {
    let time = 0;
    const d = device(), write = () => ({ n: 1, get time() { return ++time; } }), a = open(d, write()), b = open(d, write());
    a.back();
    expect(d.text()).toBe("");
    now(a, (s) => (s.n = 2));
    const text = d.text();
    d.hear();
    b.back();
    a.back();
    expect([d.text(), b.s.n]).toEqual([text, 2]);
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

  it("has what subscribers write in answer to it", () => {
    const d = device(), t = open(d, { n: 1, twice: 2 });
    later(onUpdate(t.s, () => void (t.s.twice = t.s.n * 2)));
    now(t, (s) => (s.n = 2));
    expect(json(open(d, { n: 1, twice: 2 }).s)).toEqual({ n: 2, twice: 4 });
  });

  it("makes nobody who calls persist() draw again with each change", () => {
    const d = device(), calls = vi.fn(), app = store({ open: false });
    let t: any;
    later(onUpdate(app, () => {
      calls(app.open);
      t ||= open(d, { n: 1 });
    }));
    now(t, (s) => (s.n = 2));
    expect(calls).toHaveBeenCalledTimes(1);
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
      render() { return app.open ? html`<x-small-draft></x-small-draft>` : html`closed`; }
    }
    Draft.define("x-small-draft");
    Page.define("x-small-page");
    const page = document.body.appendChild(document.createElement("x-small-page"));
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
    onUpdate(b.s, () => calls(json(b.s)));
    d.hear();
    calls.mockClear();
    now(a, (s) => s.rows.push(row(1)));
    d.hear();
    d.hear();
    expect(calls.mock.calls).toEqual([[{ rows: [row(1)], text: "" }]]);
  });

  it("keep their rows: only what is different is written", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1), row(2), row(3))), b = open(d, list()), [one, two, three] = b.s.rows;
    now(a, (s) => (s.rows.reverse(), (s.rows[0].t = "new")));
    d.hear();
    expect([b.s.rows[0] === three, b.s.rows[1] === two, b.s.rows[2] === one, three.t]).toEqual([true, true, true, "new"]);
  });

  it("two people change different things before they hear of each other: both stay", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1), row(2))), b = open(d, list());
    now(a, (s) => (s.rows[0].t = "by a"));
    now(b, (s) => (s.rows[0].done = true, s.rows.push(row(3))));
    d.hear();
    const want = { rows: [row(1, { t: "by a", done: true }), row(2), row(3)], text: "" };
    expect([json(a.s), json(b.s), json(open(d, list()).s)]).toEqual([want, want, want]);
  });

  it("write in the same moment, so one text replaces the other: both changes stay", () => {
    const d = apart(3, list), [a, b, c] = d.tabs;
    now(a, (s) => s.rows.push(row(1), row(2)));
    d.meet();
    now(a, (s) => (s.rows[0].t = "by a"));
    now(b, (s) => s.rows.splice(1, 1));
    now(c, (s) => s.rows.unshift(row(3)));
    now(a, (s) => (s.text = "also by a"));
    now(c, (s) => (s.rows[0].t = "also by c"));
    d.meet();
    const want = { rows: [row(3, { t: "also by c" }), row(1, { t: "by a" })], text: "also by a" };
    expect([json(a.s), json(b.s), json(c.s), json(d.open()), JSON.parse(d.copy())]).toEqual([want, want, want, want, want]);
  });

  it("a row that is deleted stays deleted when another tab saves", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1), row(2))), b = open(d, list());
    now(a, (s) => s.rows.shift());
    now(b, (s) => (s.text = "typing")); // b did not hear of it
    expect(open(d, list()).s.rows).toEqual([row(2)]);
    d.hear();
    expect([a.s.rows.length, b.s.rows.length]).toEqual([1, 1]);
  });

  it.each<[string, (s: any) => void, (s: any) => void, any]>([
    ["change two fields of one row: both", (s) => (s.rows[0].t = "a"), (s) => (s.rows[0].done = true), { rows: [row(1, { t: "a", done: true }), row(2)] }],
    ["change the same field: the later one", (s) => (s.rows[0].t = "a"), (s) => (s.rows[0].t = "b"), { rows: [row(1, { t: "b" }), row(2)] }],
    ["add a row each: both", (s) => s.rows.push(row(3)), (s) => s.rows.unshift(row(4)), { rows: [row(4), row(1), row(2), row(3)] }],
    ["move a row, and change it: both", (s) => s.rows.reverse(), (s) => (s.rows[0].t = "b"), { rows: [row(2), row(1, { t: "b" })] }],
    ["change a row, and move it: both", (s) => (s.rows[0].t = "a"), (s) => s.rows.reverse(), { rows: [row(2), row(1, { t: "a" })] }],
    ["delete a row, and change it: it is gone", (s) => s.rows.shift(), (s) => (s.rows[0].t = "b"), { rows: [row(2)] }],
    ["change a row, and delete it: it is gone", (s) => (s.rows[0].t = "a"), (s) => s.rows.shift(), { rows: [row(2)] }],
    ["add a tag each, to a list of texts: both", (s) => s.tags.push("a"), (s) => s.tags.push("b"), { tags: ["x", "y", "b", "a"] }],
    ["add the same tag: it is there once", (s) => s.tags.push("a"), (s) => s.tags.unshift("a"), { tags: ["x", "y", "a"] }],
    ["take out a tag, and add one: both", (s) => s.tags.shift(), (s) => s.tags.push("b"), { tags: ["y", "b"] }],
    ["change rows without an id: each place counts", (s) => s.plain.splice(1, 2, { n: 9 }), (s) => (s.plain[0].n = 0), { plain: [{ n: 0 }, { n: 9 }] }],
  ])("%s", (_, first, second, want) => {
    const d = device(), start = () => ({ rows: [row(1), row(2)], tags: ["x", "y"], plain: [{ n: 1 }, { n: 2 }, { n: 3 }] }), a = open(d, start()), b = open(d, start());
    now(a, first);
    now(b, second); // it did not hear of the other one
    d.hear();
    const all = { ...start(), ...want };
    expect([json(a.s), json(b.s), json(open(d, start()).s)]).toEqual([all, all, all]);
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
});

describe("undo", () => {
  it("after a reload goes back only to what was saved", () => {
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
    expect([s.n, open(d, { n: 1 }).s.n]).toEqual([2, 2]);
  });

  it.each(["history() first", "persist() first"])("takes back what was done here, and leaves what another tab did: %s", (order) => {
    const d = device(), a: any = { s: store({ n: 0, text: "", rows: [row(1), row(2)] }), ...d.tab() };
    let h: any;
    if (order[0] === "h") h = history(a.s);
    later(persist(a.s, key, a.storage));
    h ||= history(a.s);
    const b = open(d, { n: 0, text: "", rows: [row(1), row(2)] });
    now(a, (s) => ((s.n = 1), s.rows.splice(0, 1)));
    d.hear();
    now(b, (s) => ((s.text = "by b"), s.rows.push(row(3)), (s.rows[0].t = "by b")));
    d.hear();
    expect([h.length, json(a.s)]).toEqual([1, { n: 1, text: "by b", rows: [row(2, { t: "by b" }), row(3)] }]);
    h.undo();
    d.hear();
    const before = { n: 0, text: "by b", rows: [row(1), row(2, { t: "by b" }), row(3)] };
    expect([json(a.s), json(b.s)]).toEqual([before, before]);
    h.redo();
    expect(json(a.s)).toEqual({ n: 1, text: "by b", rows: [row(2, { t: "by b" }), row(3)] });
  });

  it("knows what is from another tab, also when it arrives in the moment of an undo", () => {
    const d = device(), a = open(d, { n: 0, text: "" }), h = history(a.s), b = open(d, { n: 0, text: "" });
    now(a, (s) => (s.n = 1));
    now(a, (s) => (s.n = 2));
    now(b, (s) => (s.text = "by b")); // a did not hear of it
    h.undo();
    expect(json(a.s)).toEqual({ n: 1, text: "by b" });
    h.undo();
    expect(json(a.s)).toEqual({ n: 0, text: "by b" });
    h.redo();
    expect(json(a.s)).toEqual({ n: 1, text: "by b" });
  });
});

describe("the Back button", () => {
  it("shows what the next page saved, and keeps what is typed right after", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1), row(2))), b = open(d, list());
    now(b, (s) => (s.rows.shift(), s.rows.push(row(3)), (s.text = "by b")));
    b.stop();
    a.news.length = 0; // not every browser tells a page that is in its cache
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
  it("is empty again after localStorage.clear(): the next change saves everything, here and in another tab", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1))), b = open(d, list());
    a.storage.clear();
    d.hear();
    expect([a.s.rows.length, b.s.rows.length, d.text()]).toEqual([1, 1, ""]);
    now(b, (s) => (s.text = "later"));
    d.hear();
    const want = { rows: [row(1)], text: "later" };
    expect([json(a.s), json(open(d, list()).s)]).toEqual([want, want]);
  });

  it("is full: it says so once, all goes on, and later all is saved", () => {
    const d = device(), t = open(d, list()), seen: boolean[] = [];
    later(onUpdate(t.s, () => void seen.push(t.stop.open)));
    d.limit = d.size() + 300;
    for (let i = 0; i < 20; i++) now(t, (s) => s.rows.push(row(i)));
    expect([t.s.rows.length, messages()]).toEqual([20, [broken]]);
    d.limit = Infinity;
    now(t, (s) => (s.text = "there is room again"));
    expect(json(open(d, list()).s)).toEqual(json(t.s));
    expect(seen).toEqual([true, false, true]); // who shows it hears of it, and only then
  });

  it("is full, and another tab makes room: what was changed here is not lost", () => {
    const d = device(), a = now(open(d, list()), (s) => s.rows.push(row(1, { t: "x".repeat(99) }), row(2))), b = open(d, list());
    d.limit = d.size();
    now(a, (s) => (s.rows[1].t = "long ".repeat(9)));
    now(a, (s) => s.rows.push(row(3)));
    expect(a.stop.open).toBe(false);
    now(b, (s) => s.rows.shift());
    d.limit = Infinity;
    d.hear();
    const want = { rows: [row(2, { t: "long ".repeat(9) }), row(3)], text: "" };
    expect([json(a.s), json(b.s), a.stop.open]).toEqual([want, want, true]);
  });

  it("is not allowed: it says so once, and all goes on", () => {
    const storage = new Proxy({} as Storage, { get() { throw Error("denied"); } }), s = store({ n: 1 }), stop = persist(s, key, storage);
    later(stop);
    expect(stop.open).toBe(false); // the first page that is drawn can say it
    s.n = 2;
    flush();
    s.n = 3;
    flush();
    expect([s.n, messages()]).toEqual([3, [broken]]);
  });

  it.each([["there is none", undefined], ["it is an empty object, as in Node 25", {}]])("%s: a page says so", (_, value) => {
    vi.stubGlobal("localStorage", value);
    const s = store({ n: 1 });
    later(persist(s, key));
    s.n = 2;
    flush();
    expect([s.n, messages()]).toEqual([2, [broken]]);
  });

  it("is on a server, where all visitors would share it: nothing is read or written", () => {
    sessionStorage.app = '{"n":7}';
    vi.stubGlobal("document", undefined);
    const s = store({ n: 1 }), stop = persist(s, key, sessionStorage);
    s.n = 2;
    flush();
    stop();
    expect([s.n, sessionStorage.app, messages()]).toEqual([2, '{"n":7}', []]);
  });

  it.each(['{"n":5,"text":"cut o', "dark"])("has something that is no JSON (%s): it says so, and the next change replaces it", (text) => {
    localStorage.app = text;
    const s = store({ n: 1 });
    later(persist(s, key));
    expect([s.n, localStorage.app, messages()]).toEqual([1, text, ['[jods] What is saved as "app" is no JSON. The next change replaces it.']]);
    s.n = 2;
    flush();
    expect(JSON.parse(localStorage.app)).toEqual({ n: 2 });
  });

  it.each(["5", "null", "[]", '"dark"'])("has %s, which is no object: the store stays as it is", (text) => {
    localStorage.app = text;
    const s = store({ n: 1, rows: [1] });
    later(persist(s, key));
    expect(json(s)).toEqual({ n: 1, rows: [1] });
    s.n = 2;
    flush();
    expect(JSON.parse(localStorage.app)).toEqual({ n: 2, rows: [1] });
  });

  it("has __proto__: that does not count", () => {
    localStorage.app = '{"a":2,"__proto__":{"bad":1},"b":{"__proto__":{"bad":1},"c":1},"rows":[{"id":1,"__proto__":{"bad":1}}]}';
    const s: any = store({ a: 1, b: { c: 0 }, rows: [{ id: 1 }] });
    later(persist(s, key));
    expect([s.a, s.b.c, s.bad, s.b.bad, s.rows[0].bad, ({} as any).bad]).toEqual([2, 1, undefined, undefined, undefined, undefined]);
  });
});
