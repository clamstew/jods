// Second review of 7.0, the core, the drawing and the hooks. Each of these fails at b45beecb5
import React, { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useJods } from "../../frameworks/react/useJods";
import { history } from "../../history";
import { html as plain, render } from "../../html";
import { html, render as takeOver } from "../../html/hydrate";
import { flush, json, onUpdate, store } from "../../index";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => void vi.restoreAllMocks());
async function show(ui: React.ReactElement) {
  const el = document.body.appendChild(document.createElement("div")), root = createRoot(el);
  await act(async () => root.render(ui));
  return Object.assign(el, { end: () => act(() => root.unmount()) });
}
const sent = (inside: string): HTMLElement => Object.assign(document.body.appendChild(document.createElement("main")), { innerHTML: inside });

describe("a <select> with value=", () => {
  const cities: Record<string, string[]> = { ch: ["Bern", "Basel"], it: ["Milan", "Rome"] };
  it("shows the value of the store when its options change in the same drawing", () => {
    const s = store({ country: "ch", city: "Bern" }), root = document.createElement("div");
    const draw = () => render(root, plain`<select value=${s.city}>${cities[s.country].map((x) => plain`<option key=${x}>${x}</option>`)}</select>`);
    draw();
    s.country = "it";
    s.city = "Rome";
    draw();
    expect(root.querySelector("select")!.value).toBe("Rome"); // was "Milan"
  });
  it("shows it when the options were gone for a moment", () => {
    const s = store({ size: "l", sizes: ["s", "m", "l"] }), root = document.createElement("div");
    const draw = () => render(root, plain`<select value=${s.size}>${s.sizes.map((x) => plain`<option key=${x}>${x}</option>`)}</select>`);
    draw();
    for (const next of [[], ["s", "m", "l"]]) { s.sizes = next; draw(); }
    expect(root.querySelector("select")!.value).toBe("l"); // was "s"
  });
  it("keeps what somebody chose, also when the store has a value that is not in the list", () => {
    const s = store({ size: "XXL", n: 0 }), root = document.createElement("div");
    const draw = () => render(root, plain`<select value=${s.size}><option>s</option><option>m</option></select><i>${s.n}</i>`);
    draw();
    const select = root.querySelector("select")!;
    select.value = "m"; // somebody chose this
    s.n++;
    draw();
    expect(select.value).toBe("m"); // was ""
  });
  it("keeps what somebody chose before our script was there", () => {
    const root = sent("<select><option>s</option><option>m</option></select>"), select = root.querySelector("select")!;
    select.value = "m";
    takeOver(root, html`<select value=${"s"}><option>s</option><option>m</option></select>`);
    expect([root.querySelector("select") === select, select.value]).toEqual([true, "m"]); // was "s"
  });
});

describe("HTML from a server", () => {
  class Bad extends HTMLElement { static on: any; set v(x: any) { Bad.on?.(x); } }
  customElements.define("rs-setter", Bad);
  it("an error in the first drawing: later one click counts once", () => {
    const root = sent("<button>go</button><rs-setter></rs-setter>");
    let n = 0;
    const draw = () => takeOver(root, html`<button @click=${() => n++}>go</button><rs-setter .v=${1}></rs-setter>`);
    Bad.on = () => { throw Error("not ready"); };
    expect(draw).toThrow();
    Bad.on = undefined;
    draw();
    root.querySelector("button")!.click();
    expect(n).toBe(1); // was 2
  });
  it("a setter that draws the same place again", () => {
    const root = sent("<b>1</b><rs-setter></rs-setter>"), draw = (n: number) => takeOver(root, html`<b>${n}</b><rs-setter .v=${n}></rs-setter>`);
    Bad.on = (n: number) => n === 1 && draw(2);
    draw(1);
    draw(3);
    expect(root.querySelector("b")!.textContent).toBe("3"); // was "2", for ever
    Bad.on = undefined;
  });
});

describe("a copy from json() in a store", () => {
  it("json() of where it came from stays right", () => {
    const form = store({ first: { name: "Ann" }, now: { name: "" } });
    form.now = json(form.first);
    form.now.name = "Bob";
    expect([form.first.name, json(form.first).name, json(form).first.name]).toEqual(["Ann", "Ann", "Ann"]); // json() said "Bob"
    form.now = json(form.first); // Reset
    expect(form.now.name).toBe("Ann");
  });
});

describe("frozen data in a store", () => {
  it("the same frozen object again is no change", () => {
    const none = Object.freeze([]), s = store({ rows: none as readonly unknown[] }), past = history(s);
    s.rows = none;
    flush();
    let ran = 0;
    onUpdate(s, () => void (s.rows, ran++));
    s.rows = none;
    flush();
    expect([ran, past.canUndo]).toEqual([1, false]);
  });
  it("an effect in React that writes what a query gave ends", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const s = store({ rows: [] as readonly { id: number }[] }), data = Object.freeze([Object.freeze({ id: 1 })]);
    let n = 0;
    function List() {
      const { rows } = useJods(s);
      n++;
      useEffect(() => { s.rows = data; });
      return <p>{rows.length}</p>;
    }
    const el = await show(<List />).catch(String); // was: Maximum update depth exceeded
    expect([(el as any).textContent, n < 5]).toEqual(["1", true]);
  });
  it("a getter in it becomes its value, as the docs say", () => {
    const s = store({ user: null as any });
    s.user = Object.freeze({ first: "Ann", get full() { return `${this.first} Lee`; } });
    s.user.first = "Eva";
    expect([s.user.first, s.user.full]).toEqual(["Eva", "Ann Lee"]);
  });
  it("what Immer makes of a part of the store: it freezes what it did not change too", () => {
    const s = store({ user: { name: "Ann", address: { city: "Bern" } } });
    const next = { ...s.user, name: "Eva" }; // s.user = produce(s.user, (user) => { user.name = "Eva" })
    Object.freeze(next.address);
    s.user = Object.freeze(next) as any;
    s.user.address.city = "Rome"; // threw
    expect(json(s)).toEqual({ user: { name: "Eva", address: { city: "Rome" } } });
  });
});

describe("useJods()", () => {
  it("a selector that begins to read another store, and still gives the same", async () => {
    const ui = store({ all: false }), cart = store({ total: 0 });
    const View = () => <p>{useJods(ui, (s) => (s.all ? cart.total : 0))}</p>;
    const el = await show(<View />);
    await act(async () => { ui.all = true; });
    await act(async () => { cart.total = 5; });
    expect(el.textContent).toBe("5"); // was "0"
  });
  it("a store inside of another one: the text is in the field when the event is done, or the caret jumps to the end", async () => {
    const form = store({ text: "" }), app = store({ form });
    const Field = () => <input value={useJods(form).text} onChange={(e) => { app.form.text = e.target.value; }} />;
    const el = await show(<Field />), input = el.querySelector("input")!;
    let at = "";
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "a");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      at = input.value;
    });
    expect(at).toBe("a"); // was "": React put the old text back
  });
});

describe("undo and a store that was in this one before", () => {
  const app = () => {
    const cart = store({ n: 0 }), s = store({ cart: cart as { n: number } | null, page: "a" }), past = history(s);
    s.cart = null;
    flush();
    return { cart, s, past };
  };
  it("takes back only what is in this one", () => {
    const { cart, s, past } = app();
    s.page = "b";
    cart.n = 5; // in the same turn
    past.undo();
    expect([s.page, cart.n]).toEqual(["a", 5]); // was 0
  });
  it("a later change there does not go into the last step", () => {
    const { cart, s, past } = app();
    cart.n = 5;
    past.undo();
    expect([s.cart, cart.n]).toEqual([{ n: 5 }, 5]); // was 0
  });
  it("what was changed and then taken out in one turn comes back as it was", () => {
    const cart = store({ n: 0 }), s = store({ cart: cart as { n: number } | null }), past = history(s);
    cart.n = 5;
    s.cart = null;
    past.undo();
    expect(s.cart).toEqual({ n: 0 });
  });
});
