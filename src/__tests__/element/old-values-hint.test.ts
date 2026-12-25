import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { html } from "../../html";

type Dev = typeof import("../../index.dev");
type Element = typeof import("../../element");

let dev: Dev;
let element: Element;
let warn: any;
let n = 0;

// Each hint is given once, so every test gets fresh modules
beforeEach(async () => {
  vi.resetModules();
  dev = await import("../../index.dev");
  element = await import("../../element");
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const hints = () =>
  warn.mock.calls.map((call: any[]) => call.join(" ")).filter((text: string) => text.startsWith("[jods/element]"));
const drawn = () => vi.advanceTimersByTimeAsync(5);
const later = () => vi.advanceTimersByTimeAsync(3000);

type More = Record<string, unknown>;
function define(render: (this: any, el: any) => any, more: More = {}) {
  const tag = `old-value-${++n}`;
  class El extends element.JodsElement {
    constructor() {
      super();
      Object.assign(this, more);
    }
  }
  El.prototype.render = render;
  El.define(tag);
  return tag;
}
const add = (tag: string): any => document.body.appendChild(document.createElement(tag));
const mount = (render: (this: any, el: any) => any, more?: More) => add(define(render, more));
const make = (): any =>
  dev.store({ n: 1, name: "Ash", rows: [{ id: "r1", text: "tea" }, { id: "r2", text: "jam" }] } as any);

describe("hint: an element shows an old value of a store that it reads as a whole", () => {
  const json = (s: any): any => dev.json(s);
  it.each<[string, (s: any) => () => any, (s: any) => void]>([
    ["json(s).key", (s) => () => html`<b>${json(s).name}</b>`, (s) => (s.name = "Bea")],
    ["a number", (s) => () => html`${json(s).n} rows`, (s) => s.n++],
    ["a row that changed", (s) => () => html`${json(s).rows.map((r: any) => html`<li>${r.text}</li>`)}`, (s) => (s.rows[1].text = "oat")],
    ["a row that is gone", (s) => () => html`${json(s).rows.map((r: any) => html`<li>${r.text}</li>`)}`, (s) => s.rows.shift()],
    ["a key that is gone", (s) => () => html`${json(s).name}`, (s) => delete s.name],
    ["setState()", (s) => () => html`${json(s).name}`, (s) => s.setState({ name: "Bea" })],
    ["getState().key", (s) => () => html`${s.getState().name}`, (s) => (s.name = "Bea")],
    ["JSON.stringify(s)", (s) => () => html`<pre>${JSON.stringify(s)}</pre>`, (s) => (s.rows[0].text = "oat")],
    ["JSON.stringify(json(s), null, 2)", (s) => () => html`<pre>${JSON.stringify(json(s), null, 2)}</pre>`, (s) => s.rows.push({ id: "r3" })],
  ])("%s", async (_, render, change) => {
    const s = make();
    const el = mount(render(s));
    const before = el.textContent;
    await later();
    expect(hints()).toEqual([]); // nothing has changed yet
    change(s);
    await later();
    expect(el.textContent).toBe(before); // what the hint is about
    expect(hints()).toEqual([
      `[jods/element] <${el.localName}> shows an old value: render() reads a store with json() or getState(), and the element does not follow it. Read its keys instead, such as store.count, or declare it: stores = [store].`,
    ]);
  });

  it("without html, in a shadow root, and next to a store that it declares", async () => {
    const s = make();
    const mine = dev.store({ a: 1 });
    mount(function (this: any) {
      this.textContent = json(s).name;
    });
    mount(() => html`${json(s).name}`, { stores: [mine] });
    const tag = `old-value-${++n}`;
    class Shadow extends element.JodsElement {
      static shadow = true;
      render() {
        return html`<p>${json(s).name}</p>`;
      }
    }
    Shadow.define(tag);
    add(tag);
    s.name = "Bea";
    await later();
    expect(new Set(hints()).size).toBe(3); // each names its own element
  });

  it("once for each kind of element", async () => {
    const s = make();
    const tag = define(() => html`${json(s).name}`);
    add(tag);
    add(tag);
    for (const name of ["Bea", "Cy"]) {
      s.name = name;
      await later();
    }
    expect(hints()).toHaveLength(1);
  });

  it("does what it says: read the key, or declare the store", async () => {
    const s = make();
    const mine = dev.store({ a: 1 });
    mount(() => html`${json(s).name}`).remove();
    const all = [
      mount(() => html`${s.name}`),
      mount(() => html`${json(s).name}`, { stores: [s] }),
      mount(() => html`${json(s).name} ${mine.a}`, { stores: [s] }),
    ];
    s.name = "Bea";
    mine.a = 2;
    expect(vi.getTimerCount()).toBe(0); // nothing to look at, also not for the element that is gone
    await later();
    expect(all.map((el) => el.textContent)).toEqual(["Bea", "Bea", "Bea 2"]);
    expect(hints()).toEqual([]);
  });
});

describe("no hint when the page is right", () => {
  const json = (s: any): any => dev.json(s);
  type Case = [string, (s: any, mine: any) => void, ((s: any, mine: any) => void)?];
  const rename = (s: any) => (s.name = "Bea");
  it.each<Case>([
    ["the store never changes", (s) => mount(() => html`${json(s).name}`), () => {}],
    ["the value is back before anybody looks", (s) => mount(() => html`${json(s).name}`), (s) => ((s.name = "Bea"), (s.name = "Ash"))],
    ["an equal object", (s) => mount(() => html`<pre>${JSON.stringify(s)}</pre>`), (s) => (s.rows = json(s).rows)],
    ["drawn for another store", (s, mine) => mount(() => html`${json(s).name} ${mine.a}`), (s, mine) => (rename(s), mine.a++)],
    ["drawn for another key", (s) => mount(() => html`${json(s).name} ${s.n}`), (s) => (s.n++, rename(s))],
    ["drawn a little later", (s, mine) => mount(() => html`${json(s).name} ${mine.a}`), (s, mine) => (rename(s), setTimeout(() => mine.a++, 1000))],
    ["drawn by hand", (s) => mount(() => html`${json(s).name}`, { onconnect(this: any) { s.subscribe(() => this.update()); } })],
    ["read in onrender()", (s) => mount(({ name }) => html`${name || "Ash"}`, { onrender: () => json(s).name })],
    ["read in onconnect()", (s) => mount(({ name }) => html`${name || "Ash"}`, { onconnect: () => json(s).name })],
    ["read in an event", (s) => mount(() => html`<button @click=${() => json(s).name}>Ash</button>`).querySelector("button").click()],
    ["read in a computed()", (s) => { const name = dev.computed(() => json(s).name); mount(() => html`${name()}`); }],
    ["a child reads it", (s) => { const child = define(() => html`${"Ash"}`, { onconnect: () => json(s).name }); mount(function (this: any, { name }) { this.innerHTML = `<${child} title="${name}"></${child}>`; }); }],
    ["the key is not in render()", (s) => mount(() => html`${json(s).n} Ash`)],
    ["another row", (s) => mount(() => html`${json(s).rows.find((r: any) => r.id === "r1").text}`), (s) => ((s.rows[1].text = "oat"), s.rows.push({ id: "r3", text: "rye" }))],
    ["the value is still in the store", (s) => mount(() => html`${json(s).rows[0].text}`), (s) => s.rows.reverse()],
    ["a field: the user typed it", (s) => mount(function (this: any) { this.innerHTML = `<textarea>${json(s).name}</textarea><input value="${json(s).name}">`; })],
    ["the code changed the text itself", (s) => { const el = mount(() => html`<b>${json(s).name}</b>`); s.subscribe(() => (el.querySelector("b").textContent = s.name)); }],
    ["a copy to edit", (s) => mount(function (this: any) { this.draft ??= json(s); return html`${this.draft.name}<pre>${JSON.stringify(this.draft)}</pre>`; })],
    ["a part of it, kept on purpose", (s) => mount(function (this: any) { this.name ??= json(s).name; this.row ??= json(s).rows[0]; return html`${this.name} ${this.row.text}`; }), (s) => (rename(s), (s.rows[0].text = "oat"))],
    ["drawn since then without it", (s, mine) => mount(() => html`${mine.a === 1 ? json(s).name : "Ash"}`), (s, mine) => (mine.a++, setTimeout(rename, 10, s))],
    ["not visible, such as a closed dialog", (s) => { const el = mount(() => html`<p>${json(s).name}</p>`); el.querySelector("p").checkVisibility = () => false; }],
    ["in a closed <details>", (s) => mount(() => html`<details><summary>Who</summary>${json(s).name}</details>`)],
    ["an element that is not visible", (s) => (mount(() => html`${json(s).name}`).checkVisibility = () => false)],
    ["a tab in the background", (s) => { vi.spyOn(document, "hidden", "get").mockReturnValue(true); mount(() => html`${json(s).name}`); }],
    ["a computed in it", (s) => { s.big = dev.computed(() => s.name.toUpperCase()); mount(() => html`${json(s).big}<pre>${JSON.stringify(json(s).big)}</pre>`); }, (s) => s.n++],
    ["only a part of it: json(s.rows)", (s) => mount(() => html`${json(s.rows)[0].text}`), (s) => (s.rows[0].text = "oat")],
    ["JSON of something else", (s) => mount(() => (json(s), html`<pre>{"name":"Bo"}</pre><pre>{"x":1}</pre><pre>{x</pre>`))],
    ["the element is gone", (s) => { const el = mount(() => html`${json(s).name}`); s.subscribe(() => s.name === "Bea" && el.remove()); }],
    ["render() throws", (s) => { vi.spyOn(console, "error").mockImplementation(() => {}); mount(() => { json(s); throw new Error("x"); }); }],
  ])("%s", async (_, start, change = rename) => {
    const s = make();
    const mine = dev.store({ a: 1 });
    start(s, mine);
    await drawn();
    change(s, mine);
    await later();
    expect(hints()).toEqual([]);
  });

  it("an element that draws itself every few seconds", async () => {
    const s = make();
    const tag = `old-value-${++n}`;
    class Clock extends element.JodsElement {
      timer: any;
      onconnect() {
        this.timer = setInterval(() => this.update(), 5000);
      }
      ondisconnect() {
        clearInterval(this.timer);
      }
      render() {
        return html`${json(s).name}`;
      }
    }
    Clock.define(tag);
    const el = add(tag);
    s.name = "Bea";
    await later();
    await later();
    expect(el.textContent).toBe("Bea");
    expect(hints()).toEqual([]);
    el.remove();
  });
});

describe("the hint changes nothing", () => {
  it("runs no computed, and leaves no timer without a change", async () => {
    const s = make();
    const run = vi.fn(() => s.n);
    s.twice = dev.computed(run);
    mount(() => html`${dev.json(s).name}`);
    expect(vi.getTimerCount()).toBe(0);
    const runs = run.mock.calls.length;
    s.name = "Bea";
    await later();
    expect(hints()).toHaveLength(1);
    expect(run).toHaveBeenCalledTimes(runs);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a store that is too large, or holds another one, gets no hint and no error", async () => {
    const error = vi.spyOn(console, "error");
    const inner = dev.store({ x: 1 });
    for (const more of [{ inner }, { list: Array.from({ length: 6000 }, (_, i) => i) }]) {
      const s: any = dev.store({ name: "Ash", ...more } as any);
      mount(() => html`${dev.json(s).name}`);
      s.name = "Bea";
    }
    await later();
    expect(hints()).toEqual([]);
    expect(error).not.toHaveBeenCalled();
  });
});
