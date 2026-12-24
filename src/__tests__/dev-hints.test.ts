import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as main from "../index";
import { html } from "../html";
import { batch } from "../batch";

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

const wait = () => new Promise((done) => setTimeout(done, 130));
const said = () => warn.mock.calls.map((call: any[]) => call.join(" "));
const jodsHints = () => said().filter((text: string) => /^\[jods(\/element)?\]/.test(text)); // not the "[jods:store]" log of the source

function mount(render: (this: any, el: any) => any, more: object = {}) {
  const tag = `dev-hint-${++n}`;
  class El extends element.JodsElement {}
  Object.assign(El.prototype, more);
  El.prototype.render = render;
  El.define(tag);
  const el: any = document.createElement(tag);
  document.body.append(el);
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
    dev.store({ a: [1], m: new Map(), d: new Date(), n: null, get g() { return getter(); } });
    dev.store(new Point() as any);
    dev.store({});
    expect(getter).toHaveBeenCalledTimes(1);
    expect(jodsHints()).toEqual([]);
  });
});

describe("assigning a computed", () => {
  it("names the key and the fix", () => {
    const s: any = dev.store({ a: 1, total: dev.computed(() => 2) });
    expect(() => (s.total = 3)).toThrow(/"total" is computed.*Change the values it reads/);
    expect(() => batch(s, () => (s.total = 3))).toThrow(/"total" is computed/);
    expect(s.total).toBe(2);
  });

  it("does not get in the way of a new computed, a setter, or copies", () => {
    const total: any = dev.computed(() => 2);
    const s: any = dev.store({ a: 1, total });
    expect({ ...s }).toEqual({ a: 1, total: expect.anything() });
    expect(dev.json(s)).toEqual({ a: 1, total: 2 });
    s.total = dev.computed(() => 5);
    expect(s.total).toBe(5);
    delete s.total;
    expect({ ...s }).toEqual({ a: 1 });

    const set = vi.fn();
    const writable: any = dev.computed(() => 2);
    const s2: any = dev.store({ writable });
    writable.set = set;
    s2.writable = 9;
    expect(set).toHaveBeenCalledWith(9);
  });
});

describe("a Map, Set or Date changed in place", () => {
  it.each([
    ["Map", () => new Map(), (v: any) => v.set("a", 1), "plain object"],
    ["Set", () => new Set(), (v: any) => v.add("a"), "plain array"],
    ["Date", () => new Date(0), (v: any) => v.setFullYear(2001), "new Date(...)"],
  ])("%s: an element that shows it is out of date", async (_name, make, change, text) => {
    const s: any = dev.store({ value: make() });
    mount(() => html`${String(s.value.size ?? s.value)}`);
    change(s.value);
    change(s.value);
    await wait();
    expect(jodsHints()).toEqual([expect.stringContaining(text)]);
    expect(jodsHints()[0]).toContain("store.value");
  });

  it("also for a computed and a subscriber that read it", async () => {
    const s: any = dev.store({ a: new Set(), b: new Set() });
    const size = dev.computed(() => s.a.size);
    (size as any)();
    s.a.add(1);
    dev.onUpdate(s, () => void s.b.size);
    s.b.add(1);
    await wait();
    expect(jodsHints()).toEqual([
      expect.stringContaining("store.a"),
      expect.stringContaining("store.b"),
    ]);
  });

  it("is quiet when that is fine", async () => {
    const s: any = dev.store({
      cache: new Map(), copied: new Set(), counted: new Set(), painted: new Set(), same: new Set([1]), gone: new Set(), n: 0,
    });
    s.cache.set("a", 1); // nothing reads it
    mount(() => html`${s.n} ${s.copied.size}`);
    s.copied.add(1);
    s.copied = new Set(s.copied); // a copy tells the store
    await wait();

    mount(() => html`${s.n} ${s.counted.size}`);
    s.counted.add(1);
    s.n++; // so does another key, as a version number
    await wait();

    const el = mount(() => html`${s.painted.size}`);
    s.painted.add(1);
    el.update(); // painted by hand
    await wait();

    mount(() => html`${s.same.size}`);
    s.same.add(1); // nothing changed
    mount(() => html`${s.gone.size}`).remove();
    s.gone.add(1); // nobody shows it any more
    await wait();
    expect(jodsHints()).toEqual([]);
  });

  it("leaves the value itself as it was", () => {
    const map = new Map([["a", 1]]);
    const s: any = dev.store({ map });
    expect(s.map).toBe(map);
    expect(map.set("b", 2)).toBe(map);
    expect(map.delete("b")).toBe(true);
    expect(Object.keys(map)).toEqual([]);
    expect(structuredClone(map)).toEqual(new Map([["a", 1]]));
    expect(() => dev.store({ m: Object.freeze(new Map()) })).not.toThrow();
  });
});

describe("json() in render()", () => {
  it("json(store) in an element that does not follow it", async () => {
    const s = dev.store({ a: 1 });
    const el = mount(() => html`${JSON.stringify(dev.json(s))}`);
    await wait();
    expect(jodsHints()).toEqual([]); // nothing has gone wrong yet
    s.a = 2;
    await wait();
    expect(el.textContent).toContain('"a":1');
    expect(jodsHints()).toEqual([expect.stringMatching(/json\(store\) in render\(\).*Read the keys you show/)]);
  });

  it("json({ total }) with a computed", async () => {
    const s = dev.store({ a: 1 });
    const total = dev.computed(() => s.a * 2);
    mount(() => html`${JSON.stringify(dev.json({ total }))}`);
    s.a = 2;
    await wait();
    expect(jodsHints()).toEqual([expect.stringContaining("total()")]);
  });

  it("is quiet when the element does paint again, or is gone", async () => {
    const s = dev.store({ a: 1, list: [{ n: 1 }] });
    const total = dev.computed(() => s.a * 2);
    const read = mount(() => html`${s.a} ${s.list[0].n} ${JSON.stringify(dev.json(s))} ${JSON.stringify(dev.json({ total }))}`);
    const declared = mount(() => html`${JSON.stringify(dev.json(s))}`, { store: s });
    const byHand = mount(() => html`${JSON.stringify(dev.json(s))}`, {
      onconnect(this: any) {
        s.subscribe(() => this.update());
      },
    });
    const slow = mount(() => html`${JSON.stringify(dev.json(s))}`, {
      onconnect(this: any) {
        s.subscribe(() => setTimeout(() => this.update(), 20));
      },
    });
    mount(() => html`${JSON.stringify(dev.json(s))}`).remove();
    mount(() => html`${JSON.stringify(dev.json(s.list))}`);
    s.a = 2;
    await wait();
    s.list[0].n = 2;
    await wait();
    expect(jodsHints()).toEqual([]);
    for (const el of [declared, byHand, slow]) expect(el.textContent).toContain('"n":2');
    expect(read.textContent).toContain('"total":4');
  });

  it("does not keep adding listeners when an element paints often", async () => {
    const s = dev.store({ a: 1, n: 0 });
    mount(() => html`${s.n} ${JSON.stringify(dev.json(s))}`);
    for (let i = 0; i < 20; i++) {
      s.n++;
      await Promise.resolve();
    }
    await wait();
    const { signals } = (s as any)[Symbol.for("jods.sc")];
    expect(signals.get("a")[0].subscribers.size).toBeLessThan(3);
  });
});

describe("computed() and onUpdate()", () => {
  it("computed(value)", () => {
    dev.computed(3 as any);
    expect(jodsHints()).toEqual([expect.stringContaining("computed() needs a function, but got number")]);
  });

  it("onUpdate() with swapped arguments, or a part of a store", () => {
    const s = dev.store({ list: [1] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    dev.onUpdate((() => {}) as any, s as any);
    dev.onUpdate(s.list as any, () => {});
    dev.onUpdate(s, () => {});
    dev.onUpdate({ plain: 1 } as any, () => {});
    expect(jodsHints()).toEqual([
      expect.stringContaining("onUpdate(store, (state)"),
      expect.stringContaining("a part of a store"),
    ]);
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

  it("define() with a function: the browser still throws, and the hint says what to write", () => {
    expect(() => element.define("dev-hint-fn", (() => html`x`) as any)).toThrow();
    element.define("dev-hint-class", class extends HTMLElement {});
    expect(jodsHints()).toEqual([
      expect.stringMatching(/needs a class.*extends JodsElement.*MyApp\.define\("dev-hint-fn"\)/),
    ]);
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
    expect(jodsHints()).toEqual([expect.stringContaining("a string of HTML")]);
  });

  it("an async render() with a result, but not one that changes the DOM itself", async () => {
    mount((async () => html`<b>x</b>`) as any);
    mount(async function (this: any) {
      this.textContent = "x";
    });
    await wait();
    expect(jodsHints()).toEqual([expect.stringContaining("async render()")]);
  });

  it("a function shown as its source code, but not a handler or a property", () => {
    const total = dev.computed(() => 1);
    mount(() => html`<p>${[html`<b>${total}</b>`]}</p>`);
    mount(() => html`<button @click=${() => 1} .foo=${() => 2} @focus="${() => 3}">${1}</button><!-- ${() => 4} -->`);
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

describe("a form that loads the page again", () => {
  const send = async (view: any, more = {}) => {
    const el = mount(() => view, more);
    const form = el.querySelector("form");
    form.addEventListener("submit", () => {});
    form.dispatchEvent(
      Object.assign(new Event("submit", { bubbles: true, cancelable: true }), {
        submitter: el.querySelector("button"),
      })
    );
    await wait();
  };

  it("warns for a button without type in a form without @submit", async () => {
    await send(html`<form><button @click=${() => {}}>Add</button></form>`);
    expect(jodsHints()).toEqual([expect.stringContaining('type="button"')]);
  });

  it("is quiet when the form is handled, or sends something", async () => {
    await send(html`<form @submit=${() => {}}><button>Add</button></form>`);
    await send(html`<form action="/x"><button>Add</button></form>`);
    await send(html`<form method="dialog"><button>Close</button></form>`);
    await send(html`<form><input name="q" value="a"><button>Search</button></form>`);
    await send(html`<form><button formaction="/x">Go</button></form>`);
    await send(html`<form><button>Go</button></form>`, {
      onconnect(this: any) {
        this.addEventListener("submit", (e: Event) => e.preventDefault());
      },
    });
    expect(jodsHints()).toEqual([]);
  });
});

// Through the package's own `exports`, as an app would load it
const root = resolve(__dirname, "../..");
describe.skipIf(!existsSync(resolve(root, "dist/index.dev.js")))("the built package", () => {
  const run = (flags: string[]) =>
    execFileSync(process.execPath, [...flags, "--input-type=module", "-e", `
      import { createRequire } from "node:module";
      import { store, json } from "jods";
      import { batch } from "jods/batch";
      import { store as reactStore } from "jods/react";
      console.warn = (text) => console.log("hint", text.slice(0, 24));
      const cjs = createRequire(import.meta.url)("jods");
      for (const make of [store, cjs.store]) make([1]);
      // Stores work across all entries, whichever build each one is
      for (const s of [store({ a: { b: 1 } }), reactStore({ a: { b: 1 } })]) {
        let calls = 0;
        s.subscribe(() => calls++, { skipInitialCall: true });
        json(s);
        batch(s, () => { s.a.b = 2; s.a.b = 3; });
        console.log(calls, JSON.stringify(json(s)), JSON.stringify(cjs.json(s)));
      }`], { cwd: root, encoding: "utf8" }).trim().split("\n");
  const works = Array(2).fill('1 {"a":{"b":3}} {"a":{"b":3}}');

  it("gives hints with the development condition", () => {
    expect(run(["-C", "development"])).toEqual([
      ...Array(2).fill("hint [jods] store() got an ar"),
      ...works,
    ]);
  });

  it("has none without it", () => {
    expect(run([])).toEqual(works);
  });
});
