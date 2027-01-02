import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as main from "../index";
import * as live from "../live";
import * as devLive from "../live.dev";
import { html } from "../html";
import { store, flush, onUpdate as jodsOnUpdate } from "../index";
import { readersOf } from "../test/engineTestUtils";

type Dev = typeof import("../index.dev");
type Element = typeof import("../element");

let dev: Dev;
let element: Element;
let warn: any;
let n = 0;

// Each hint is given once, so every test gets fresh modules. The core has to be
// the same copy for both, as in the published files.
beforeEach(async () => {
  vi.resetModules();
  dev = await import("../index.dev");
  element = await import("../element");
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const wait = () => new Promise((done) => setTimeout(done, 20));
const said = () => warn.mock.calls.map((call: any[]) => call.join(" "));
const jodsHints = () => said().filter((text: string) => /^\[jods(\/element)?\]/.test(text)); // not the "[jods:store]" log of the source

function mount(render: (this: any, el: any) => any, more: object = {}) {
  const tag = `dev-hint-${++n}`;
  class El extends element.JodsElement {}
  Object.assign(El.prototype, more);
  El.prototype.render = render;
  flush();
  El.define(tag);
  const el: any = document.createElement(tag);
  document.body.append(el);
  flush();
  return el;
}

describe("the development entry", () => {
  it("exports the same names as the published one", () => {
    expect(Object.keys(dev).sort()).toEqual(Object.keys(main).sort());
  });
});

describe("store()", () => {
  it.each([
    [[1, 2], "store({ items: [...] })"],
    ["x", "got string"],
    [3, "got number"],
    [() => ({ a: 1 }), "Call the function first"],
    [new Map(), "got Map"],
    [Promise.resolve({}), "Await it first"],
  ])("says what is wrong with %s", (value, text) => {
    dev.store(value as any);
    dev.store(value as any);
    expect(jodsHints()).toEqual([expect.stringContaining(text)]);
  });

  it("still throws for null, and says why", () => {
    expect(() => dev.store(null as any)).toThrow(TypeError);
    expect(jodsHints()[0]).toContain("got null");
  });

  it("is quiet for objects and class instances, and runs a getter no more than store() does", () => {
    const getter = vi.fn(() => 1);
    class Point {
      x = 1;
    }
    const state = () => ({ a: [1], m: new Map(), d: new Date(), n: null, get g() { return getter(); } });
    store(state());
    const runs = getter.mock.calls.length;
    getter.mockClear();
    dev.store(state());
    dev.store(new Point() as any);
    dev.store({});
    dev.store(Object.assign(new Map(), { a: 1 }) as any);
    dev.store(Object.assign(() => {}, { a: 1 }) as any);
    expect(getter).toHaveBeenCalledTimes(runs);
    expect(jodsHints()).toEqual([]);
  });
});

describe("computed() and onUpdate()", () => {
  it("computed(value)", () => {
    dev.computed(3 as any);
    expect(jodsHints()).toEqual([expect.stringContaining("computed() needs a function, but got number")]);
    // As before the hint: no error
    const total: any = dev.computed("x" as any);
    expect([Object.keys(dev.store({ total })), JSON.stringify({ total }), total.rows]).toEqual([["total"], "{}", undefined]);
  });

  it("onUpdate() with swapped arguments or no store", () => {
    const s = dev.store({ list: [1] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => dev.onUpdate((() => {}) as any, s as any)).toThrow(TypeError);
    
    dev.onUpdate(s, () => {});
    dev.onUpdate({ plain: 1 } as any, () => {});
    expect(jodsHints()).toEqual([
      expect.stringContaining("onUpdate(store, ()"),
      
      expect.stringContaining("not a store"),
    ]);
    expect(() => dev.onUpdate(s, ((state: any) => state.list) as any)).toThrow(TypeError);
    expect(jodsHints().at(-1)).toContain("gets no arguments since 5.0");
  });

});

describe("a subscriber that writes what it reads", () => {
  it("once per key, and only when it did not end by itself", () => {
    const s = dev.store<any>({ go: 0, n: 0, max: 0, rows: [] as number[] });
    jodsOnUpdate(s, () => void (s.max = Math.max(s.max, s.n))); // ends: the second time it is the same
    s.n = 3;
    flush();
    expect(s.max).toBe(3);
    expect(jodsHints()).toEqual([]);
    jodsOnUpdate(s, () => void (s.go && s.n++));
    s.go = 1;
    s.go = 2;
    flush();
    expect(jodsHints()).toEqual([expect.stringContaining('A subscriber changes "n", which it also reads, each time it runs')]);
  });
});

describe("calls from other libraries", () => {
  it("computed().value", () => {
    const total: any = dev.computed(() => 2);
    expect(total()).toBe(2);
    expect(Object.keys(total)).not.toContain("value");
    expect(jodsHints()).toEqual([]);
    expect(total.value).toBeUndefined();
    expect(jodsHints()).toEqual([expect.stringContaining("total(), not total.value")]);
    total.value = 5; // an app's own field
    expect(total.value).toBe(5);
  });

  it("a key of the result, read from the computed itself", () => {
    let runs = 0;
    const rows = [1, 2];
    const view: any = dev.computed(() => {
      runs++;
      return { rows, days: 2, get done() { return true; } };
    });
    expect(view.rows).toBeUndefined();
    expect(view.rows).toBeUndefined();
    const { days, done } = view;
    expect([days, done, runs]).toEqual([undefined, undefined, 0]);
    expect(jodsHints()).toEqual([
      expect.stringContaining("Call it: view().rows, not view.rows."),
      expect.stringContaining("view().days"),
      expect.stringContaining("view().done"),
    ]);
  });

  it("says nothing where the key works, or when a library asks for one", async () => {
    const s: any = dev.store({
      list: [1, 2],
      view: dev.computed((): any => ({ rows: s.list, days: 2 })),
      count() { return this.view.rows.length; },
    });
    const total: any = dev.computed(() => s.list.filter((n: number) => n > 1));
    flush();
    expect([s.view.rows.length, s.count(), dev.json(s).view.days, total().length]).toEqual([2, 2, 2, 1]);
    dev.onUpdate(s, () => void s.view.rows);
    const view: any = dev.computed(() => ({ rows: s.list }));
    for (const key of ["then", "toJSON", "nodeType", "$$typeof", "asymmetricMatch", "displayName", "__esModule"]) void view[key];
    await view;
    JSON.stringify({ view });
    flush();
    expect(view).not.toEqual({ rows: [1] });
    expect([view().rows.length, view.name, view.length]).toEqual([2, main.computed(() => 1).name, 1]);
    view.rows = 5; // an app's own field
    flush();
    expect(view.rows).toBe(5);
    expect(jodsHints()).toEqual([]);
  });

  it("leaves a computed as it is", () => {
    const [mine, published]: any[] = [dev.computed(() => 2), main.computed(() => 2)];
    expect("value" in mine).toBe(false);
    expect(Reflect.ownKeys(mine).map(String)).toEqual(Reflect.ownKeys(published).map(String));
    expect(mine.set).toBeUndefined();
    expect(mine instanceof Function).toBe(published instanceof Function);
    expect([mine.call(), mine.bind()(), String(mine)]).toEqual([2, 2, String(published)]);
    expect(jodsHints()).toEqual([]);
  });

  it("define() takes a class or a function, and says what to write instead of the rest", () => {
    element.define("dev-hint-fn", () => html`x`);
    element.define("dev-hint-props", { size: 40 }, () => html`x`);
    element.define("dev-hint-class", class extends HTMLElement {});
    element.define("dev-hint-class", { render() {} } as any); // does nothing: the name is taken
    expect(jodsHints()).toEqual([]);
    element.define("dev-hint-order", (() => html`x`) as any, { size: 40 } as any);
    element.define("dev-hint-object", { render() {} } as any);
    element.define("dev-hint-other", class {} as any);
    expect(() => element.define("dev-hint-nothing", undefined as any)).toThrow();
    (element.JodsElement as any).define("dev-hint-static", () => html`x`);
    expect(jodsHints()).toEqual([
      expect.stringMatching(/"dev-hint-order".*props before the function: define\("dev-hint-order", \{ size: 40 \}, \(\{ size \}\) => html/),
      expect.stringMatching(/"dev-hint-object".*needs a function that returns html.*or a class that extends JodsElement/),
      expect.stringMatching(/"dev-hint-other".*a class that does not extend JodsElement/),
      expect.stringMatching(/"dev-hint-nothing".*needs a function/),
      expect.stringMatching(/"dev-hint-static".*import \{ define \} from "jods\/element".*MyApp\.define\("dev-hint-static"\)/),
    ]);
  });
});

describe("jods/live", () => {
  const s = () => main.store({ a: 1 });
  const link = () => ({ send() {}, addEventListener() {} });
  afterEach(() => localStorage.clear());

  it("exports the same names as the published one", () => {
    expect(Object.keys(devLive)).toEqual(Object.keys(live));
  });

  it.each([
    ["persist", () => ["todos", s()], "the first argument has to be a store"],
    ["persist", () => [localStorage, s(), { key: "mine" }], "the first argument has to be a store"],
    ["persist", () => [s()], 'the second argument has to be the name that it is saved under, such as "todos"'],
    ["persist", () => [s(), { key: "mine" }], "the second argument has to be the name"],
    ["sync", () => ["/live", s()], "the first argument has to be a store"],
    ["sync", () => [link(), s()], "the first argument has to be a store"],
    ["sync", () => [s()], 'the second argument has to be the address of a server, such as "/live"'],
    ["sync", () => [s(), {}], "the second argument has to be the address"],
  ] as ["persist" | "sync", () => any[], string][])("%s: what throws in a published app throws here too, with a text that helps", (name, args, text) => {
    expect(() => (live[name] as any)(...args())).toThrow(TypeError);
    expect(() => (devLive[name] as any)(...args())).toThrow(TypeError);
    expect(() => (devLive[name] as any)(...args())).toThrow(`[jods] ${name}(store, ${name === "sync" ? "to" : "key"}): ${text}`);
    expect(jodsHints()).toEqual([]);
  });

  it("persist() with options, as in version 6: it says that nothing is saved, and why", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const { persist } of [live, devLive]) (persist as any)(s(), "mine", { debounceMs: 9 })();
    expect(error.mock.calls.map((call) => call[0])).toEqual(Array(2).fill('[jods] "mine" is not saved on this device.'));
    expect(jodsHints()).toEqual([expect.stringContaining("There are no options: what should not be saved goes into a store of its own")]);
  });

  it("persist(): what version 6 has saved under this name is not loaded, and the hint says where to read how", async () => {
    localStorage.setItem("todos", '{"a":5}');
    localStorage.setItem("other", '{"b":5}');
    const state = s(), stops = [devLive.persist(state, "todos"), devLive.persist(s(), "other")];
    await new Promise((done) => setTimeout(done, 5));
    stops.forEach((stop) => stop());
    expect(state.a).toBe(1);
    expect(jodsHints()).toEqual([expect.stringMatching(/There is "todos" from jods\/persist or from jods 6 on this device.*upgrading#saved-data/)]);
  });

  it("is quiet for calls that work", async () => {
    const state = s(), [x, y] = [new BroadcastChannel("hint"), new BroadcastChannel("hint")];
    const stops = [devLive.persist(state, "hint"), devLive.persist(s(), "mine", sessionStorage), devLive.sync(state, x), devLive.sync(s(), y), devLive.sync(s(), link as any)];
    state.a = 2;
    flush();
    await new Promise((done) => setTimeout(done, 5));
    stops.forEach((stop) => stop());
    [x, y].forEach((channel) => channel.close());
    const again = s();
    devLive.persist(again, "hint")();
    expect([again.a, jodsHints()]).toEqual([2, []]);
  });
});

describe("what render() returns", () => {
  it("a list of templates: once, not once per render", async () => {
    const s = dev.store({ list: ["a"] });
    mount(() => s.list.map((x) => html`<li>${x}</li>`));
    s.list.push("b");
    await wait();
    expect(jodsHints()).toEqual([expect.stringContaining("Return html`${list}` instead")]);
  });

  it("a string of HTML, but not a string next to a DOM it made itself", () => {
    mount(() => "<b>x</b>" as any);
    mount(function () {
      return (this.innerHTML = "<b>x</b>");
    });
    mount(function () {
      return (this.title = "x") as any;
    });
    flush();
    expect(jodsHints()).toEqual([expect.stringContaining("a string of HTML")]);
  });

  it("is quiet when onrender() shows it", () => {
    const show = {
      onrender(this: any) {
        this.innerHTML = this.view;
      },
    };
    mount(function (this: any) {
      return (this.view = "<b>x</b>");
    }, show);
    mount(function (this: any) {
      this.view = "<b>x</b>";
      return [html`<b>x</b>`];
    }, show);
    mount(function (this: any) {
      this.view = "<b>x</b>";
      return html`${dev.computed(() => 1)}`;
    }, show);
    flush();
    expect(jodsHints()).toEqual([]);
  });

  it("does not touch a promise: the app may have caught it", async () => {
    const then = vi.fn();
    mount(() => ({ then }) as any);
    const own: any = Promise.reject(new Error("caught by the app"));
    own.catch(() => {});
    own.then = then;
    mount(() => own);
    await wait();
    expect(then).not.toHaveBeenCalled();
    expect(jodsHints()).toEqual([]);
  });

  it("a computed shown as its source code, but not a handler or a property", () => {
    const total = dev.computed(() => 1);
    mount(() => html`<p>${[html`<b>${total}</b>`]}</p>`);
    mount(() => html`<button @click=${() => 1} .foo=${() => 2} @focus="${() => 3}">${1}</button><!-- ${() => 4} -->`);
    mount(() => html`<pre>${() => 5}</pre>`); // a page that shows code
    mount(() => html`<p>${Object.assign(dev.computed(() => 1), { toString: () => "1" })}</p>`);
    flush();
    expect(jodsHints()).toEqual([expect.stringContaining("${total()}, not ${total}")]);
  });

  it("also in a row that comes later", async () => {
    const s = dev.store({ list: [] as number[] });
    const total = dev.computed(() => 1);
    mount(() => html`<ul>${s.list.map(() => html`<li>${total}</li>`)}</ul>`);
    s.list.push(1);
    await wait();
    expect(jodsHints()).toEqual([expect.stringContaining("${total()}, not ${total}")]);
  });
});

describe("a development build does what the published one does", () => {
  it("does not follow what only a hint reads", async () => {
    const s: any = dev.store({ items: [{ n: 1 }], a: 1 });
    let runs = 0;
    mount(() => (runs++, html`<p .items=${s.items}></p>`));
    s.items[0] = { n: 2 };
    await wait();
    expect(runs).toBe(1);

    let rows = 0;
    mount(() => (rows++, [s.items] as any));
    const before = rows;
    s.items[0] = { n: 3 };
    await wait();
    expect(rows - before).toBeLessThanOrEqual(1);
  });

  it("store() and onUpdate() in a computed read what they read when published", () => {
    const counts = [dev, main].map(({ store, computed, onUpdate, json }) => {
      const s: any = store({ items: [{ n: 1 }], a: 1 });
      const other: any = store({ items: [{ n: 1 }], a: 1 });
      const runs = [0, 0, 0];
      const all: any[] = [
        computed(() => (++runs[0], store([s.a] as any), 0)),
        computed(() => (++runs[1], onUpdate(other.items, () => {}), 0)),
        computed(() => (++runs[2], store(other), json(s), 0)),
      ];
      const go = () => all.forEach((run) => run());
      go();
      for (const change of [() => (s.b = 1), () => (other.items[0] = 2), () => (other.b = 1), () => (other.a = 2)]) {
        change();
        go();
      }
      return runs;
    });
    expect(counts[0]).toEqual(counts[1]);
  });

  it("has nothing to say about code that works", async () => {
    const s: any = dev.store({ q: 1, cache: new Map(), timers: new Map(), name: "a", day: new Date(0) });
    const value = dev.computed(() => {
      if (!s.cache.has(s.q)) s.cache.set(s.q, s.q * 2);
      return s.cache.get(s.q);
    }) as any;
    mount(() => html`${value()} ${s.day.getTime()}`);
    dev.onUpdate(s, () => void s.timers.set("a", s.q));
    mount(function (this: any) {
      this.draft ??= dev.json(s); // a copy to edit
      return html`<input .value=${this.draft.name}>`;
    });
    class Child extends element.JodsElement {
      before = dev.json(s);
      render() {
        return html`x`;
      }
    }
    Child.define("dev-hint-child");
    mount(() => html`<dev-hint-child></dev-hint-child>`);
    s.q = 2;
    s.name = "b";
    s.day.setFullYear(2001);
    await wait();
    expect(value()).toBe(4);
    expect(s.cache.set).toBe(Map.prototype.set);
    expect(jodsHints()).toEqual([]);
  });

  it("json() in render() runs a computed once and keeps no element alive", () => {
    const s: any = dev.store({ a: 1 });
    const run = vi.fn(() => s.a);
    const total = dev.computed(run);
    mount(() => html`${JSON.stringify(dev.json({ total }))} ${JSON.stringify(dev.json(s))}`).remove();
    flush();
    expect(run).toHaveBeenCalledTimes(1);
    expect(readersOf(s)).toBe(0);
  });

  it("assigning a computed fails in the same way", () => {
    for (const { store, computed } of [dev, main]) {
      const s: any = store({ total: computed(() => 2) });
      expect(() => (s.total = 3)).toThrow(/falsish/);
      expect(Reflect.set(s, "total", 3)).toBe(false);
      new Function("s", "s.total = 3")(s);
      expect(s.total).toBe(2);
    }
  });
});

describe("a form that loads the page again", () => {
  let navigation: EventTarget & { transition?: object };
  beforeEach(() => {
    vi.stubGlobal("navigation", (navigation = new EventTarget()));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** What the browser does: submit, ask for the data, leave the page. */
  const send = async (
    el: any,
    { data = [] as string[], asks = true, after = (_leave: Event) => {} } = {}
  ) => {
    const form = el.querySelector("form");
    const go = form.dispatchEvent(
      Object.assign(new Event("submit", { bubbles: true, cancelable: true }), {
        submitter: el.querySelector("button"),
      })
    );
    const formData = new FormData();
    data.forEach((name) => formData.append(name, "1"));
    if (go && asks) form.dispatchEvent(Object.assign(new Event("formdata", { bubbles: true }), { formData }));
    const leave = new Event("navigate", { cancelable: true });
    navigation.dispatchEvent(leave);
    flush();
    after(leave);
    flush();
    await wait();
  };
  const plain = () => mount(() => html`<form><button>Go</button></form>`);

  it("warns once for a button without type in a form without @submit", async () => {
    const el = mount(() => html`<form><input><button @click=${() => {}}>Add</button></form>`);
    await send(el);
    await send(el);
    expect(jodsHints()).toEqual([expect.stringContaining('type="button"')]);
  });

  it("names the element with the form, not the ones around it", async () => {
    const outer = mount(() => null);
    const inner = plain();
    outer.append(inner);
    await send(inner);
    expect(jodsHints()).toEqual([expect.stringContaining(`<${inner.localName}>`)]);
  });

  it.each([
    ["is handled", html`<form @submit=${(e: Event) => e.preventDefault()}><button>Add</button></form>`],
    ["has an action", html`<form action="/x"><button>Add</button></form>`],
    ["closes a dialog", html`<form method="dialog"><button>Close</button></form>`],
    ["has a field with a name", html`<form><input type="checkbox" name="hasAttribute"><button>Search</button></form>`],
    ["has a field called elements", html`<form><input name="elements"><button>Search</button></form>`],
    ["has a button with its own action", html`<form><button formaction="/x">Go</button></form>`],
    ["has a button with a name", html`<form><button name="again">Go</button></form>`],
  ])("is quiet when the form %s", async (_name, view) => {
    await send(mount(() => view));
    expect(jodsHints()).toEqual([]);
  });

  it("is quiet when an element around it handles it", async () => {
    const el = plain();
    el.addEventListener("submit", (e: Event) => e.preventDefault());
    await send(el);
    expect(jodsHints()).toEqual([]);
  });

  it("is quiet when a formdata handler adds something, or the page does not go because of the form", async () => {
    await send(plain(), { data: ["added"] });
    await send(plain(), { asks: false });
    await send(plain(), { after: (leave) => leave.preventDefault() });
    await send(plain(), { after: () => navigation.dispatchEvent(new Event("navigatesuccess")) }); // a router
    await send(plain(), { after: () => (navigation.transition = {}) }); // a slow router
    vi.unstubAllGlobals(); // a browser that cannot tell
    await send(plain());
    expect(jodsHints()).toEqual([]);
  });

  it("is quiet when the form went to a new tab and the page is left later", async () => {
    const form = plain().querySelector("form");
    form.dispatchEvent(Object.assign(new Event("submit", { bubbles: true }), { submitter: null }));
    form.dispatchEvent(Object.assign(new Event("formdata", { bubbles: true }), { formData: new FormData() }));
    await new Promise((done) => setTimeout(done, 130));
    navigation.dispatchEvent(new Event("navigate"));
    await wait();
    expect(jodsHints()).toEqual([]);
  });

  it("does not fire the app's own formdata handler", () => {
    const own = vi.fn();
    const el = mount(() => html`<form @formdata=${own}><button>x</button></form>`);
    el.querySelector("form").dispatchEvent(
      Object.assign(new Event("submit", { bubbles: true }), { submitter: null })
    );
    flush();
    expect(own).not.toHaveBeenCalled();
  });
});

// Through the package's own `exports`, as an app would load it
const root = resolve(__dirname, "../..");
describe.skipIf(!existsSync(resolve(root, "dist/index.dev.js")))("the built package", () => {
  const run = (flags: string[]) =>
    execFileSync(process.execPath, [...flags, "--input-type=module", "-e", `
      import { createRequire } from "node:module";
      import { store, json, onUpdate } from "jods";
      import { batch } from "jods/batch";
      import { store as reactStore } from "jods/react";
      console.warn = (text) => console.log("hint", text.slice(0, 24));
      import * as live from "jods/live";
      const require = createRequire(import.meta.url), cjs = require("jods");
      globalThis.document = {}; // a browser: on a server nothing is saved
      for (const [each, real] of [[live, await import("./dist/live.js")], [require("jods/live"), require("./dist/live.cjs")]]) {
        try { each.persist("todos", store({ a: 1 })); } catch (e) { console.log(String(e).slice(0, 23)); }
        const data = new Map(), place = { get length() { return data.size; }, key: (i) => [...data.keys()][i], getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
        const [a, b] = [store({ n: 1 }), store({ n: 1 })], stop = each.persist(a, "k", place);
        a.n = 2;
        stop();
        real.persist(b, "k", place)();
        console.log(json(b).n);
      }
      for (const make of [store, cjs.store]) make([1]);
      // Stores work across all entries, whichever build each one is
      for (const s of [store({ a: { b: 1 } }), reactStore({ a: { b: 1 } })]) {
        let calls = -1;
        onUpdate(s, () => (JSON.stringify(s), calls++));
        json(s);
        batch(() => { s.a.b = 2; s.a.b = 3; });
        console.log(calls, JSON.stringify(json(s)), JSON.stringify(cjs.json(s)));
      }`], { cwd: root, encoding: "utf8" }).trim().split("\n");
  const works = Array(2).fill('1 {"a":{"b":3}} {"a":{"b":3}}');

  it("gives hints with the development condition", () => {
    expect(run(["-C", "development"])).toEqual([
      ...Array(2).fill(["TypeError: [jods] persi", "2"]).flat(),
      ...Array(2).fill("hint [jods] store() got an ar"),
      ...works,
    ]);
  });

  it("has none without it", () => {
    expect(run([])).toEqual([...Array(2).fill([expect.stringMatching(/^TypeError: (?!\[jods\])/), "2"]).flat(), ...works]);
  });
});

describe.skipIf(!existsSync(resolve(root, "dist/index.dev.js")))("serializability in the built package", () => {
  const run = (entry: string, commonjs = false) =>
    JSON.parse(
      execFileSync(process.execPath, ["--input-type=module", "-e", `
        import { createRequire } from "node:module";
        import { pathToFileURL } from "node:url";
        globalThis.HTMLElement ??= class {};
        const require = createRequire(import.meta.url);
        const path = ${JSON.stringify(resolve(root, "dist", entry))};
        const { store } = ${commonjs ? "require(path)" : "await import(pathToFileURL(path).href)"};
        const warnings = [];
        console.warn = (...args) => warnings.push(args.join(" "));
        store({ nested: { ok: [1, 2, 3] } });
        const quiet = warnings.length;
        store({ nested: { values: new Map() } });
        console.log(JSON.stringify({ quiet, warnings }));
      `], { cwd: root, encoding: "utf8" })
    ) as { quiet: number; warnings: string[] };

  it("warns once in dist/index.dev.js for a Map nested in initial state", () => {
    expect(run("index.dev.js")).toEqual({
      quiet: 0,
      warnings: [expect.stringContaining('Non-serializable value at "nested.values": Map is not JSON-serializable')],
    });
  });

  it.each([
    ["index.dev.cjs", true],
    ["web.dev.js", false],
    ["web.dev.cjs", true],
  ])("warns in dist/%s for a Map nested in initial state", (entry, commonjs) => {
    expect(run(entry, commonjs)).toEqual({
      quiet: 0,
      warnings: [expect.stringContaining('Non-serializable value at "nested.values": Map is not JSON-serializable')],
    });
  });

  it.each([
    ["index.dev.js", false],
    ["index.dev.cjs", true],
    ["web.dev.js", false],
    ["web.dev.cjs", true],
  ])("warns once per kind in dist/%s for 100 rows with Dates", (entry, commonjs) => {
    const warnings = JSON.parse(
      execFileSync(process.execPath, [
        "--input-type=module",
        "-e",
        `
          import { createRequire } from "node:module";
          import { pathToFileURL } from "node:url";
          globalThis.HTMLElement ??= class {};
          const require = createRequire(import.meta.url);
          const [path, commonjs] = process.argv.slice(1);
          const { store } = commonjs === "true" ? require(path) : await import(pathToFileURL(path).href);
          const warnings = [];
          console.warn = (...args) => warnings.push(args.join(" "));
          store({ rows: Array.from({ length: 100 }, () => ({ at: new Date(0), map: new Map() })) });
          console.log(JSON.stringify(warnings));
        `,
        "--",
        resolve(root, "dist", entry),
        String(commonjs),
      ], { cwd: root, encoding: "utf8" })
    ) as string[];
    expect(warnings).toEqual([
      expect.stringContaining('"rows[0].at": Date is not JSON-serializable (use an ISO string) (99 more with the same problem)'),
      expect.stringContaining('"rows[0].map": Map is not JSON-serializable (99 more with the same problem)'),
    ]);
  });

  it.each([
    ["index.js", false],
    ["index.cjs", true],
  ])("does not warn in production dist/%s", (entry, commonjs) => {
    expect(run(entry, commonjs)).toEqual({ quiet: 0, warnings: [] });
  });

  it("finds store in no other development entry", async () => {
    const { readdirSync } = await import("node:fs");
    const { createRequire } = await import("node:module");
    const require = createRequire(resolve(root, "package.json"));
    const entries = readdirSync(resolve(root, "dist")).filter((name) => name.endsWith(".dev.cjs"));
    const original = globalThis.HTMLElement;
    if (!original) (globalThis as any).HTMLElement = class {};
    try {
      expect(entries.filter((name) => "store" in require(resolve(root, "dist", name))).sort()).toEqual([
        "index.dev.cjs",
        "web.dev.cjs",
      ]);
    } finally {
      if (!original) delete (globalThis as any).HTMLElement;
    }
  });
});
