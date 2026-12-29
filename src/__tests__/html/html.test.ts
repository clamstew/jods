/**
 * `jods/html` tagged-template + in-place render tests.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { JodsElement } from "../../element";
import { html, render, type HtmlResult } from "../../html";
import { flush } from "../../index";

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

let root: HTMLDivElement;

beforeEach(() => {
  document.body.innerHTML = "";
  root = document.createElement("div");
  document.body.appendChild(root);
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("jods/html", () => {
  it("returns a lightweight { strings, values } result", () => {
    const result: HtmlResult = html`<p>${"hi"}</p>`;
    expect(result.strings).toBeDefined();
    expect(result.values).toEqual(["hi"]);
  });

  it("exposes Symbol.for(jods.render) that mounts into a root", () => {
    const result = html`<b>${"ok"}</b>`;
    const mount = (
      result as HtmlResult & {
        [key: symbol]: (root: ParentNode) => void;
      }
    )[Symbol.for("jods.render")];
    expect(mount).toBeTypeOf("function");
    mount.call(result, root);
    expect(root.querySelector("b")!.textContent).toBe("ok");
  });

  it("mounts on first render and updates text in place", () => {
    const view = (n: number) => html`<b>${n}</b>`;
    render(root, view(1));
    const b = root.querySelector("b")!;
    flush();
    expect(b.textContent).toBe("1");
    render(root, view(2));
    flush();
    expect(root.querySelector("b")).toBe(b);
    expect(b.textContent).toBe("2");
  });

  it("preserves focus and input state across in-place updates", () => {
    const view = (label: string) =>
      html`<input id="q" /><span>${label}</span>`;
    render(root, view("a"));
    const input = root.querySelector("input")!;
    input.focus();
    input.value = "typed";
    input.setSelectionRange(1, 3);
    flush();
    expect(document.activeElement).toBe(input);

    render(root, view("b"));
    flush();
    expect(root.querySelector("input")).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("typed");
    expect(root.querySelector("span")!.textContent).toBe("b");
  });

  it("skips null, undefined, false, and true child holes", () => {
    const view = (v: unknown) => html`<div>${v as never}</div>`;
    render(root, view(null));
    flush();
    expect(root.querySelector("div")!.textContent).toBe("");
    render(root, view(undefined));
    flush();
    expect(root.querySelector("div")!.textContent).toBe("");
    render(root, view(false));
    flush();
    expect(root.querySelector("div")!.textContent).toBe("");
    render(root, view(true));
    flush();
    expect(root.querySelector("div")!.textContent).toBe("");
    render(root, view(0));
    flush();
    expect(root.querySelector("div")!.textContent).toBe("0");
  });

  it("renders nested html templates and updates them in place", () => {
    const inner = (n: number) => html`<i>${n}</i>`;
    const outer = (n: number) => html`<div>${inner(n)}</div>`;
    render(root, outer(1));
    const i = root.querySelector("i")!;
    flush();
    expect(i.textContent).toBe("1");
    render(root, outer(4));
    flush();
    expect(root.querySelector("i")).toBe(i);
    expect(i.textContent).toBe("4");
  });

  it("switches templates by remounting", () => {
    render(root, html`<p>one</p>`);
    flush();
    expect(root.querySelector("p")!.textContent).toBe("one");
    render(root, html`<span>two</span>`);
    flush();
    expect(root.querySelector("p")).toBeNull();
    expect(root.querySelector("span")!.textContent).toBe("two");
  });

  it("reconciles arrays positionally as lists grow, shrink, and empty", () => {
    const view = (items: string[]) =>
      html`<ul>
        ${items.map((t) => html`<li>${t}</li>`)}
      </ul>`;
    render(root, view(["a", "b"]));
    const first = root.querySelectorAll("li")[0];
    flush();
    expect(
      Array.from(root.querySelectorAll("li")).map((li) => li.textContent)
    ).toEqual(["a", "b"]);

    render(root, view(["a", "b", "c"]));
    flush();
    expect(root.querySelectorAll("li")).toHaveLength(3);
    expect(root.querySelectorAll("li")[0]).toBe(first);

    render(root, view(["a"]));
    flush();
    expect(
      Array.from(root.querySelectorAll("li")).map((li) => li.textContent)
    ).toEqual(["a"]);

    render(root, view([]));
    flush();
    expect(root.querySelectorAll("li")).toHaveLength(0);
  });

  it("appends Node children and reuses DocumentFragment nodes on re-render", () => {
    const span = document.createElement("span");
    span.textContent = "n";
    const viewNode = () => html`<div>${span}</div>`;
    render(root, viewNode());
    flush();
    expect(root.querySelector("span")).toBe(span);
    render(root, viewNode());
    flush();
    expect(root.querySelector("span")).toBe(span);

    const frag = document.createDocumentFragment();
    const a = document.createElement("i");
    a.textContent = "A";
    const b = document.createElement("i");
    b.textContent = "B";
    frag.append(a, b);
    const viewFrag = () => html`<div>${frag}</div>`;
    render(root, viewFrag());
    flush();
    expect(
      Array.from(root.querySelectorAll("i")).map((n) => n.textContent)
    ).toEqual(["A", "B"]);
    render(root, viewFrag());
    flush();
    expect(root.querySelectorAll("i")[0]).toBe(a);
    expect(root.querySelectorAll("i")[1]).toBe(b);
    expect(
      Array.from(root.querySelectorAll("i")).map((n) => n.textContent)
    ).toEqual(["A", "B"]);
  });

  it("sets, updates, and removes single-hole attributes", () => {
    const view = (v: unknown) => html`<a href=${v as never}>x</a>`;
    render(root, view("/one"));
    const a = root.querySelector("a")!;
    flush();
    expect(a.getAttribute("href")).toBe("/one");
    render(root, view("/two"));
    flush();
    expect(root.querySelector("a")).toBe(a);
    expect(a.getAttribute("href")).toBe("/two");
    render(root, view(null));
    flush();
    expect(a.hasAttribute("href")).toBe(false);
    render(root, view(true));
    flush();
    expect(a.getAttribute("href")).toBe("");
    render(root, view(false));
    flush();
    expect(a.hasAttribute("href")).toBe(false);
  });

  it("supports quoted whole-value attribute holes", () => {
    const view = (id: string) => html`<div id="${id}"></div>`;
    render(root, view("x"));
    flush();
    expect(root.querySelector("div")!.id).toBe("x");
    render(root, view("y"));
    flush();
    expect(root.querySelector("div")!.id).toBe("y");
  });

  it("interpolates partial and multi-hole attributes", () => {
    const card = (active: boolean) =>
      html`<div class="card ${active ? "on" : ""}"></div>`;
    render(root, card(true));
    flush();
    expect(root.querySelector("div")!.getAttribute("class")).toBe("card on");
    render(root, card(false));
    flush();
    expect(root.querySelector("div")!.getAttribute("class")).toBe("card ");

    const box = (w: number, o: number) =>
      html`<div style="width:${w}%;opacity:${o}"></div>`;
    render(root, box(40, 0.5));
    flush();
    expect(root.querySelector("div")!.getAttribute("style")).toBe(
      "width:40%;opacity:0.5"
    );
    render(root, box(80, 1));
    flush();
    expect(root.querySelector("div")!.getAttribute("style")).toBe(
      "width:80%;opacity:1"
    );

    const link = (id: string, slug: string) =>
      html`<a href="/a/${id}/${slug}">go</a>`;
    render(root, link("9", "hi"));
    flush();
    expect(root.querySelector("a")!.getAttribute("href")).toBe("/a/9/hi");
    render(root, link("9", "bye"));
    flush();
    expect(root.querySelector("a")!.getAttribute("href")).toBe("/a/9/bye");
  });

  it("treats null/undefined/false as empty strings in partial attributes", () => {
    const view = (v: unknown) => html`<div class="x${v as never}y"></div>`;
    render(root, view(null));
    flush();
    expect(root.querySelector("div")!.getAttribute("class")).toBe("xy");
    render(root, view(undefined));
    flush();
    expect(root.querySelector("div")!.getAttribute("class")).toBe("xy");
    render(root, view(false));
    flush();
    expect(root.querySelector("div")!.getAttribute("class")).toBe("xy");
  });

  it("toggles boolean attributes with ?attr", () => {
    const view = (on: boolean) => html`<button ?disabled=${on}>x</button>`;
    render(root, view(true));
    const btn = root.querySelector("button")!;
    flush();
    expect(btn.hasAttribute("disabled")).toBe(true);
    expect(btn.getAttribute("disabled")).toBe("");
    render(root, view(false));
    flush();
    expect(btn.hasAttribute("disabled")).toBe(false);
  });

  it("writes aria-* true and false as text, and still removes nullish values", () => {
    const view = (v: unknown) =>
      html`<button
        aria-expanded=${v as never}
        aria-pressed="${v as never}"
        disabled=${v as never}
        hidden=${false}
        checked=${true}
      ></button>`;
    render(root, view(false));
    const btn = root.querySelector("button")!;
    flush();
    expect(btn.getAttribute("aria-expanded")).toBe("false");
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    expect(btn.hasAttribute("disabled")).toBe(false);
    expect(btn.hasAttribute("hidden")).toBe(false);
    expect(btn.getAttribute("checked")).toBe("");

    render(root, view(true));
    flush();
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    expect(btn.getAttribute("disabled")).toBe("");

    render(root, view("mixed"));
    flush();
    expect(btn.getAttribute("aria-expanded")).toBe("mixed");
    expect(btn.getAttribute("aria-pressed")).toBe("mixed");

    render(root, view("true"));
    flush();
    expect(btn.getAttribute("aria-expanded")).toBe("true");

    render(root, view(null));
    flush();
    expect(btn.hasAttribute("aria-expanded")).toBe(false);
    expect(btn.hasAttribute("aria-pressed")).toBe(false);
    expect(btn.hasAttribute("disabled")).toBe(false);

    render(root, view(undefined));
    flush();
    expect(btn.hasAttribute("aria-expanded")).toBe(false);
    expect(btn.hasAttribute("aria-pressed")).toBe(false);

    render(root, html`<i ARIA-EXPANDED=${false}></i>`);
    flush();
    expect(root.querySelector("i")!.getAttribute("aria-expanded")).toBe("false");
  });

  it("binds .value on input without rewriting the same value", () => {
    const view = (v: string, extra: string) =>
      html`<input .value=${v} /><span>${extra}</span>`;
    render(root, view("abc", "1"));
    const input = root.querySelector("input")!;
    flush();
    expect(input.value).toBe("abc");
    input.focus();
    input.setSelectionRange(1, 2);
    render(root, view("abc", "2"));
    flush();
    expect(root.querySelector("input")).toBe(input);
    expect(input.value).toBe("abc");
    expect(document.activeElement).toBe(input);
    render(root, view("xyz", "2"));
    flush();
    expect(input.value).toBe("xyz");
  });

  it("applies <select .value> after option children exist", () => {
    const view = (v: string) =>
      html`<select .value=${v}>
        <option value="a">A</option>
        <option value="b">B</option>
      </select>`;
    render(root, view("b"));
    const sel = root.querySelector("select")!;
    flush();
    expect(sel.value).toBe("b");
    render(root, view("a"));
    flush();
    expect(root.querySelector("select")).toBe(sel);
    expect(sel.value).toBe("a");
  });

  it("adds, swaps, removes, and keeps stable @event listeners", () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = (fn: ((e: Event) => void) | null) =>
      html`<button @click=${fn}>x</button>`;

    render(root, view(first));
    const btn = root.querySelector("button")!;
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    flush();
    expect(first).toHaveBeenCalledTimes(1);

    render(root, view(first));
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    flush();
    expect(first).toHaveBeenCalledTimes(2);

    render(root, view(second));
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    flush();
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);

    render(root, view(null));
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    flush();
    expect(second).toHaveBeenCalledTimes(1);
    expect(root.querySelector("button")).toBe(btn);
  });

  it("applies an initial undefined hole instead of skipping it", () => {
    const view = (v: unknown) => html`<div title=${v as never}>x</div>`;
    render(root, view(undefined));
    flush();
    expect(root.querySelector("div")!.hasAttribute("title")).toBe(false);
    render(root, view("ok"));
    flush();
    expect(root.querySelector("div")!.getAttribute("title")).toBe("ok");
  });

  it("recovers after container.replaceChildren() with the same template", () => {
    const view = (n: number) => html`<b>${n}</b>`;
    render(root, view(1));
    const first = root.querySelector("b")!;
    root.replaceChildren();
    flush();
    expect(root.querySelector("b")).toBeNull();
    render(root, view(2));
    const next = root.querySelector("b")!;
    flush();
    expect(next).not.toBe(first);
    expect(next.textContent).toBe("2");
    expect(next.parentNode).toBe(root);
  });

  it("renders SVG via template parsing", () => {
    const view = (r: number) =>
      html`<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r=${r}></circle></svg>`;
    render(root, view(2));
    const svg = root.querySelector("svg")!;
    const circle = root.querySelector("circle")!;
    flush();
    expect(svg.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(circle.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(circle.getAttribute("r")).toBe("2");
    render(root, view(4));
    flush();
    expect(root.querySelector("circle")).toBe(circle);
    expect(circle.getAttribute("r")).toBe("4");
  });

  it("renders nested html inside svg", () => {
    const inner = (r: number) => html`<circle cx="5" cy="5" r=${r}></circle>`;
    const outer = (r: number) => html`<svg>${inner(r)}</svg>`;
    render(root, outer(3));
    const circle = root.querySelector("circle")!;
    flush();
    expect(circle.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(circle.getAttribute("r")).toBe("3");
    render(root, outer(6));
    flush();
    expect(root.querySelector("circle")).toBe(circle);
    expect(circle.getAttribute("r")).toBe("6");
  });

  it("does not shift attribute binding across HTML comments", () => {
    const view = (t: string) =>
      html`<!-- n --><div title=${t}></div><span></span>`;
    render(root, view("ok"));
    const div = root.querySelector("div")!;
    const span = root.querySelector("span")!;
    flush();
    expect(div.title).toBe("ok");
    expect(div.getAttribute("title")).toBe("ok");
    expect(span.hasAttribute("title")).toBe(false);
  });

  it("binds attributes on elements after comments inside a parent", () => {
    render(root, html`<div><!-- header --><span title=${"x"}>x</span></div>`);
    const span = root.querySelector("span")!;
    flush();
    expect(span.getAttribute("title")).toBe("x");
    expect(span.textContent).toBe("x");
  });

  it("binds SVG attributes after comments", () => {
    const view = (r: number) =>
      html`<svg><!-- n --><circle r=${r}></circle></svg>`;
    render(root, view(2));
    const circle = root.querySelector("circle")!;
    flush();
    expect(circle.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(circle.getAttribute("r")).toBe("2");
    render(root, view(5));
    flush();
    expect(root.querySelector("circle")).toBe(circle);
    expect(circle.getAttribute("r")).toBe("5");
  });

  it("does not treat <!DOCTYPE> as an element when binding attributes", () => {
    const view = (t: string) => html`<!DOCTYPE html><div title=${t}></div>`;
    render(root, view("doc"));
    flush();
    expect(root.querySelector("div")!.getAttribute("title")).toBe("doc");
  });

  it("allows whitespace around '=' in attribute, property, boolean, and event holes", () => {
    const click = vi.fn();
    render(root, html`<div id = ${"ok"}></div>`);
    flush();
    expect(root.querySelector("div")!.id).toBe("ok");

    render(root, html`<div class = "card ${"on"}"></div>`);
    flush();
    expect(root.querySelector("div")!.getAttribute("class")).toBe("card on");

    render(root, html`<input .value = ${"abc"} />`);
    flush();
    expect(root.querySelector("input")!.value).toBe("abc");

    render(root, html`<button ?disabled = ${true}>x</button>`);
    flush();
    expect(root.querySelector("button")!.hasAttribute("disabled")).toBe(true);

    render(root, html`<button @click = ${click}>x</button>`);
    root.querySelector("button")!.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    flush();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("says what is wrong with a value where an attribute name should be", () => {
    expect(() => render(root, html`<p ${"hidden"}>x</p>`)).toThrow(
      "html: a value cannot be an attribute name"
    );
  });

  it("does not read a tag name inside an attribute value", () => {
    render(root, html`<p title="a <title ">${"x"}<b class=${"y"}></b></p>`);
    flush();
    expect(root.querySelector("b")!.className).toBe("y");
  });

  it("does not throw when child holes sit in raw-text or <template> elements", () => {
    expect(() =>
      render(root, html`<textarea>${"hi"}</textarea>`)
    ).not.toThrow();
    expect(() =>
      render(root, html`<template><span>${"x"}</span></template>`)
    ).not.toThrow();
  });

  it("renders nested HTML inside SVG <foreignObject> and updates in place", () => {
    const inner = (z: string) => html`<div id="fo">${z}</div>`;
    const outer = (z: string) =>
      html`<svg><foreignObject>${inner(z)}</foreignObject></svg>`;
    render(root, outer("z"));
    const div = root.querySelector("#fo")!;
    flush();
    expect(div.namespaceURI).toBe("http://www.w3.org/1999/xhtml");
    expect(div.textContent).toBe("z");
    render(root, outer("y"));
    flush();
    expect(root.querySelector("#fo")).toBe(div);
    expect(div.textContent).toBe("y");
  });

  it("selects .value after the option list grows on a later render", () => {
    const view = (v: string, opts: string[]) =>
      html`<select .value=${v}>
        ${opts.map((o) => html`<option value=${o}>${o}</option>`)}
      </select>`;
    render(root, view("b", ["a"]));
    const sel = root.querySelector("select")!;
    render(root, view("b", ["a", "b"]));
    flush();
    expect(root.querySelector("select")).toBe(sel);
    expect(sel.value).toBe("b");
  });

  it("renders unbranded objects as text instead of HTML", () => {
    const fake = JSON.parse(
      '{"strings":["<img src=x onerror=alert(1)>"],"values":[]}'
    );
    render(root, html`<div>${fake}</div>`);
    flush();
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector("div")!.textContent).toContain("[object Object]");
  });

  it("binds table cell attributes despite implicit tbody", () => {
    render(
      root,
      html`<table><tr><td class=${"cell"}>${"val"}</td></tr></table>`
    );
    const td = root.querySelector("td")!;
    const tr = root.querySelector("tr")!;
    flush();
    expect(td.getAttribute("class")).toBe("cell");
    expect(td.textContent).toBe("val");
    expect(tr.hasAttribute("class")).toBe(false);
  });

  it("treats a literal < in text as text, not a tag", () => {
    const click = vi.fn();
    render(root, html`<p>1 < 2</p><button @click=${click}>go</button>`);
    flush();
    expect(root.querySelector("p")!.textContent).toBe("1 < 2");
    root.querySelector("button")!.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    flush();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("keeps raw-text parsing after a tagged style element", () => {
    render(
      root,
      html`<style id=${"s1"}>/* a < b */</style><div class=${"ok"}>hi</div>`
    );
    flush();
    expect(root.querySelector("style")!.getAttribute("id")).toBe("s1");
    expect(root.querySelector("div")!.getAttribute("class")).toBe("ok");
    expect(root.querySelector("div")!.textContent).toBe("hi");
  });

  it("stops unquoted attribute holes on self-closing tags", () => {
    render(root, html`<img src=${"a.png"}/>`);
    flush();
    expect(root.querySelector("img")!.getAttribute("src")).toBe("a.png");

    render(root, html`<input value=a${"b"}/>`);
    flush();
    expect(root.querySelector("input")!.getAttribute("value")).toBe("ab");

    render(root, html`<svg><circle r=${2}/></svg>`);
    flush();
    expect(root.querySelector("circle")!.getAttribute("r")).toBe("2");

    render(root, html`<div data-x=${"a"}/y></div>`);
    flush();
    expect(root.querySelector("div")!.getAttribute("data-x")).toBe("a/y");
  });

  it("resets a rejected controlled input edit on re-render", () => {
    const view = (v: string) => html`<input .value=${v} />`;
    render(root, view("123"));
    const input = root.querySelector("input")!;
    flush();
    expect(input.value).toBe("123");
    input.value = "123a";
    render(root, view("123"));
    flush();
    expect(root.querySelector("input")).toBe(input);
    expect(input.value).toBe("123");
  });

  it("clears foreign DOM and recovers from partial detachment", () => {
    const view = (n: number) => html`<b>${n}</b><i>x</i>`;
    render(root, view(1));
    root.innerHTML = "<p>foreign</p>";
    render(root, view(2));
    flush();
    expect(root.querySelector("p")).toBeNull();
    expect(root.querySelector("b")!.textContent).toBe("2");
    expect(root.querySelectorAll("b")).toHaveLength(1);

    const marker = root.querySelector("i")!;
    marker.remove();
    render(root, view(3));
    flush();
    expect(root.querySelector("b")!.textContent).toBe("3");
    expect(root.querySelectorAll("i")).toHaveLength(1);
    expect(root.querySelectorAll("b")).toHaveLength(1);
  });

  it("does not let a static <!--/j0--> comment steal a child hole", () => {
    const view = (t: string) => html`<div><!--/j0-->${t}</div>`;
    render(root, view("hi"));
    flush();
    expect(root.querySelector("div")!.textContent).toBe("hi");
    render(root, view("yo"));
    flush();
    expect(root.querySelector("div")!.textContent).toBe("yo");
  });

  it("keeps following siblings when static marker-like comments precede a child hole", () => {
    const cases: Array<(t: string) => ReturnType<typeof html>> = [
      (t) => html`<div><!--/j#0-->${t}<span>keep</span></div>`,
      (t) => html`<div><!--j#0-->${t}<span>keep</span></div>`,
      (t) => html`<div><!--j#-->${t}<span>keep</span></div>`,
      (t) => html`<div><!--/j#0 -->${t}<span>keep</span></div>`,
    ];
    for (const view of cases) {
      document.body.innerHTML = "";
      root = document.createElement("div");
      document.body.appendChild(root);
      render(root, view("hi"));
      flush();
      expect(root.querySelector("span")!.textContent).toBe("keep");
      expect(root.querySelector("div")!.textContent).toContain("hi");
      render(root, view("yo"));
      flush();
      expect(root.querySelector("span")!.textContent).toBe("keep");
      expect(root.querySelector("div")!.textContent).toContain("yo");
    }
  });

  it("does not steal bindings from a static data-jods-e attribute", () => {
    render(
      root,
      html`<span id=${"real"}></span><div data-jods-e="0"></div>`
    );
    const span = root.querySelector("span")!;
    const div = root.querySelector("div")!;
    flush();
    expect(span.id).toBe("real");
    expect(span.getAttribute("id")).toBe("real");
    expect(div.getAttribute("data-jods-e")).toBe("0");
    expect(div.hasAttribute("id")).toBe(false);
  });

  it("throws if render() is given an unbranded object and does not inject HTML", () => {
    const fake = JSON.parse(
      '{"strings":["<img src=x onerror=alert(1)>"],"values":[]}'
    );
    flush();
    expect(() => render(root, fake as any)).toThrow(TypeError);
    expect(root.querySelector("img")).toBeNull();
    expect(root.innerHTML).toBe("");
  });

  it("clears foreign DOM when re-rendering an empty template", () => {
    render(root, html``);
    flush();
    expect(root.innerHTML).toBe("");
    root.innerHTML = "<p>foreign</p>";
    render(root, html``);
    flush();
    expect(root.innerHTML).toBe("");
  });

  it("integrates with JodsElement render()", async () => {
    const s = store({ count: 0 });
    class Counter extends JodsElement {
      store = s;
      render() {
        render(
          this.root,
          html`<button @click=${() => s.count++}>+</button><b>${s.count}</b>`
        );
      }
    }
    Counter.define(uniqueName("html-counter"));
    const el = new Counter();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("0");
    const b = el.querySelector("b")!;
    el.querySelector("button")!.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    await new Promise<void>((r) => setTimeout(r));
    expect(el.querySelector("b")).toBe(b);
    expect(b.textContent).toBe("1");
  });
});
