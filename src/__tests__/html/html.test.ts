/**
 * `jods/html` tagged-template + in-place render tests.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { JodsElement, define } from "../../element";
import { html, render, type HtmlResult } from "../../html";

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

  it("mounts on first render and updates text in place", () => {
    const view = (n: number) => html`<b>${n}</b>`;
    render(root, view(1));
    const b = root.querySelector("b")!;
    expect(b.textContent).toBe("1");
    render(root, view(2));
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
    expect(document.activeElement).toBe(input);

    render(root, view("b"));
    expect(root.querySelector("input")).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("typed");
    expect(root.querySelector("span")!.textContent).toBe("b");
  });

  it("skips null, undefined, false, and true child holes", () => {
    const view = (v: unknown) => html`<div>${v as never}</div>`;
    render(root, view(null));
    expect(root.querySelector("div")!.textContent).toBe("");
    render(root, view(undefined));
    expect(root.querySelector("div")!.textContent).toBe("");
    render(root, view(false));
    expect(root.querySelector("div")!.textContent).toBe("");
    render(root, view(true));
    expect(root.querySelector("div")!.textContent).toBe("");
    render(root, view(0));
    expect(root.querySelector("div")!.textContent).toBe("0");
  });

  it("renders nested html templates and updates them in place", () => {
    const inner = (n: number) => html`<i>${n}</i>`;
    const outer = (n: number) => html`<div>${inner(n)}</div>`;
    render(root, outer(1));
    const i = root.querySelector("i")!;
    expect(i.textContent).toBe("1");
    render(root, outer(4));
    expect(root.querySelector("i")).toBe(i);
    expect(i.textContent).toBe("4");
  });

  it("switches templates by remounting", () => {
    render(root, html`<p>one</p>`);
    expect(root.querySelector("p")!.textContent).toBe("one");
    render(root, html`<span>two</span>`);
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
    expect(
      Array.from(root.querySelectorAll("li")).map((li) => li.textContent)
    ).toEqual(["a", "b"]);

    render(root, view(["a", "b", "c"]));
    expect(root.querySelectorAll("li")).toHaveLength(3);
    expect(root.querySelectorAll("li")[0]).toBe(first);

    render(root, view(["a"]));
    expect(
      Array.from(root.querySelectorAll("li")).map((li) => li.textContent)
    ).toEqual(["a"]);

    render(root, view([]));
    expect(root.querySelectorAll("li")).toHaveLength(0);
  });

  it("appends Node children and reuses DocumentFragment nodes on re-render", () => {
    const span = document.createElement("span");
    span.textContent = "n";
    const viewNode = () => html`<div>${span}</div>`;
    render(root, viewNode());
    expect(root.querySelector("span")).toBe(span);
    render(root, viewNode());
    expect(root.querySelector("span")).toBe(span);

    const frag = document.createDocumentFragment();
    const a = document.createElement("i");
    a.textContent = "A";
    const b = document.createElement("i");
    b.textContent = "B";
    frag.append(a, b);
    const viewFrag = () => html`<div>${frag}</div>`;
    render(root, viewFrag());
    expect(
      Array.from(root.querySelectorAll("i")).map((n) => n.textContent)
    ).toEqual(["A", "B"]);
    render(root, viewFrag());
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
    expect(a.getAttribute("href")).toBe("/one");
    render(root, view("/two"));
    expect(root.querySelector("a")).toBe(a);
    expect(a.getAttribute("href")).toBe("/two");
    render(root, view(null));
    expect(a.hasAttribute("href")).toBe(false);
    render(root, view(true));
    expect(a.getAttribute("href")).toBe("");
    render(root, view(false));
    expect(a.hasAttribute("href")).toBe(false);
  });

  it("supports quoted whole-value attribute holes", () => {
    const view = (id: string) => html`<div id="${id}"></div>`;
    render(root, view("x"));
    expect(root.querySelector("div")!.id).toBe("x");
    render(root, view("y"));
    expect(root.querySelector("div")!.id).toBe("y");
  });

  it("interpolates partial and multi-hole attributes", () => {
    const card = (active: boolean) =>
      html`<div class="card ${active ? "on" : ""}"></div>`;
    render(root, card(true));
    expect(root.querySelector("div")!.getAttribute("class")).toBe("card on");
    render(root, card(false));
    expect(root.querySelector("div")!.getAttribute("class")).toBe("card ");

    const box = (w: number, o: number) =>
      html`<div style="width:${w}%;opacity:${o}"></div>`;
    render(root, box(40, 0.5));
    expect(root.querySelector("div")!.getAttribute("style")).toBe(
      "width:40%;opacity:0.5"
    );
    render(root, box(80, 1));
    expect(root.querySelector("div")!.getAttribute("style")).toBe(
      "width:80%;opacity:1"
    );

    const link = (id: string, slug: string) =>
      html`<a href="/a/${id}/${slug}">go</a>`;
    render(root, link("9", "hi"));
    expect(root.querySelector("a")!.getAttribute("href")).toBe("/a/9/hi");
    render(root, link("9", "bye"));
    expect(root.querySelector("a")!.getAttribute("href")).toBe("/a/9/bye");
  });

  it("treats null/undefined/false as empty strings in partial attributes", () => {
    const view = (v: unknown) => html`<div class="x${v as never}y"></div>`;
    render(root, view(null));
    expect(root.querySelector("div")!.getAttribute("class")).toBe("xy");
    render(root, view(undefined));
    expect(root.querySelector("div")!.getAttribute("class")).toBe("xy");
    render(root, view(false));
    expect(root.querySelector("div")!.getAttribute("class")).toBe("xy");
  });

  it("toggles boolean attributes with ?attr", () => {
    const view = (on: boolean) => html`<button ?disabled=${on}>x</button>`;
    render(root, view(true));
    const btn = root.querySelector("button")!;
    expect(btn.hasAttribute("disabled")).toBe(true);
    expect(btn.getAttribute("disabled")).toBe("");
    render(root, view(false));
    expect(btn.hasAttribute("disabled")).toBe(false);
  });

  it("binds .value on input without rewriting the same value", () => {
    const view = (v: string, extra: string) =>
      html`<input .value=${v} /><span>${extra}</span>`;
    render(root, view("abc", "1"));
    const input = root.querySelector("input")!;
    expect(input.value).toBe("abc");
    input.focus();
    input.setSelectionRange(1, 2);
    render(root, view("abc", "2"));
    expect(root.querySelector("input")).toBe(input);
    expect(input.value).toBe("abc");
    expect(document.activeElement).toBe(input);
    render(root, view("xyz", "2"));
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
    expect(sel.value).toBe("b");
    render(root, view("a"));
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
    expect(first).toHaveBeenCalledTimes(1);

    render(root, view(first));
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(first).toHaveBeenCalledTimes(2);

    render(root, view(second));
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(first).toHaveBeenCalledTimes(2);
    expect(second).toHaveBeenCalledTimes(1);

    render(root, view(null));
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(second).toHaveBeenCalledTimes(1);
    expect(root.querySelector("button")).toBe(btn);
  });

  it("applies an initial undefined hole instead of skipping it", () => {
    const view = (v: unknown) => html`<div title=${v as never}>x</div>`;
    render(root, view(undefined));
    expect(root.querySelector("div")!.hasAttribute("title")).toBe(false);
    render(root, view("ok"));
    expect(root.querySelector("div")!.getAttribute("title")).toBe("ok");
  });

  it("recovers after container.replaceChildren() with the same template", () => {
    const view = (n: number) => html`<b>${n}</b>`;
    render(root, view(1));
    const first = root.querySelector("b")!;
    root.replaceChildren();
    expect(root.querySelector("b")).toBeNull();
    render(root, view(2));
    const next = root.querySelector("b")!;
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
    expect(svg.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(circle.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(circle.getAttribute("r")).toBe("2");
    render(root, view(4));
    expect(root.querySelector("circle")).toBe(circle);
    expect(circle.getAttribute("r")).toBe("4");
  });

  it("renders nested html inside svg", () => {
    const inner = (r: number) => html`<circle cx="5" cy="5" r=${r}></circle>`;
    const outer = (r: number) => html`<svg>${inner(r)}</svg>`;
    render(root, outer(3));
    const circle = root.querySelector("circle")!;
    expect(circle.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(circle.getAttribute("r")).toBe("3");
    render(root, outer(6));
    expect(root.querySelector("circle")).toBe(circle);
    expect(circle.getAttribute("r")).toBe("6");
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
    define(uniqueName("html-counter"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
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
