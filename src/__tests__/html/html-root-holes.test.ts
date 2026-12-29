/**
 * A nested `jods/html` template whose child hole sits at the template's root
 * (not inside an element) keeps that hole's content.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

let root: HTMLElement;
const shown = (el: Element = root) => el.innerHTML.replace(/<!--.*?-->/g, "");

beforeEach(() => {
  root = document.createElement("div");
});

describe("jods/html nested templates with a hole at their root", () => {
  it("renders and updates text next to an element", () => {
    const view = (t: string) => html`<p>${html`${t}<hr />`}</p>`;
    render(root, view("x"));
    flush();
    expect(shown()).toBe("<p>x<hr></p>");
    const hr = root.querySelector("hr");
    render(root, view("y"));
    flush();
    expect(shown()).toBe("<p>y<hr></p>");
    expect(root.querySelector("hr")).toBe(hr);
  });

  it("renders a template that is only holes and text", () => {
    const view = (on: boolean, a: string, b: string) =>
      html`<p>${on ? html`${a} and ${b}` : "off"}</p>`;
    render(root, view(true, "a", "b"));
    flush();
    expect(shown()).toBe("<p>a and b</p>");
    render(root, view(true, "c", "d"));
    flush();
    expect(shown()).toBe("<p>c and d</p>");
    render(root, view(false, "", ""));
    flush();
    expect(shown()).toBe("<p>off</p>");
    render(root, view(true, "e", "f"));
    flush();
    expect(shown()).toBe("<p>e and f</p>");
  });

  it("keeps list rows that start with a hole through grow, shrink and reorder", () => {
    const view = (xs: string[]) => html`<ul>${xs.map((x) => html`${x}<br />`)}</ul>`;
    render(root, view(["1", "2"]));
    flush();
    expect(shown()).toBe("<ul>1<br>2<br></ul>");
    const brs = Array.from(root.querySelectorAll("br"));
    render(root, view(["0", "1", "2"]));
    flush();
    expect(shown()).toBe("<ul>0<br>1<br>2<br></ul>");
    expect(Array.from(root.querySelectorAll("br")).slice(0, 2)).toEqual(brs);
    render(root, view(["2"]));
    flush();
    expect(shown()).toBe("<ul>2<br></ul>");
    render(root, view([]));
    flush();
    expect(shown()).toBe("<ul></ul>");
    render(root, view(["a", "b", "c"]));
    flush();
    expect(shown()).toBe("<ul>a<br>b<br>c<br></ul>");
  });

  it("keeps nested templates, arrays and nodes inside a root hole", () => {
    const node = document.createElement("mark");
    const inner = (v: unknown) => html`<b>pre</b>${v}<i>post</i>`;
    const deep = (t: string) => html`<u>${t}</u>`;
    const view = (v: unknown) => html`<div>${[inner(v), inner("t")]}</div>`;
    render(root, view(deep("deep")));
    flush();
    expect(shown()).toBe("<div><b>pre</b><u>deep</u><i>post</i><b>pre</b>t<i>post</i></div>");
    const u = root.querySelector("u");
    render(root, view(deep("deeper")));
    flush();
    expect(root.querySelector("u")).toBe(u);
    expect(u!.textContent).toBe("deeper");
    render(root, view([1, node, html`${"x"}`]));
    flush();
    expect(shown()).toBe(
      "<div><b>pre</b>1<mark></mark>x<i>post</i><b>pre</b>t<i>post</i></div>"
    );
    expect(root.querySelector("mark")).toBe(node);
    render(root, view(null));
    flush();
    expect(shown()).toBe("<div><b>pre</b><i>post</i><b>pre</b>t<i>post</i></div>");
  });

  it("moves a root hole's content with its template when an earlier child appears", () => {
    const row = (t: string) => html`${t}<br />`;
    const view = (lead: unknown, t: string) => html`<p>${lead}${row(t)}</p>`;
    const two = (lead: unknown, t: string) => html`<p>${[lead, row(t)]}</p>`;
    render(root, view(null, "x"));
    flush();
    expect(shown()).toBe("<p>x<br></p>");
    render(root, view("lead ", "x"));
    flush();
    expect(shown()).toBe("<p>lead x<br></p>");

    const other = document.createElement("div");
    render(other, two(null, "x"));
    flush();
    expect(shown(other)).toBe("<p>x<br></p>");
    // The row is now second in the array: its nodes and its text are re-placed.
    render(other, two(html`<b>lead</b>`, "y"));
    flush();
    expect(shown(other)).toBe("<p><b>lead</b>y<br></p>");
  });

  it("removes a root hole's content together with its template", () => {
    const row = (t: string) => html`${t}<br />`;
    const view = (xs: string[]) => html`<p>${xs.map(row)}<b>end</b></p>`;
    render(root, view(["a", "b", "c"]));
    const end = root.querySelector("b");
    render(root, view(["a"]));
    flush();
    expect(shown()).toBe("<p>a<br><b>end</b></p>");
    render(root, view([]));
    flush();
    expect(shown()).toBe("<p><b>end</b></p>");
    expect(root.querySelector("b")).toBe(end);
  });
});
