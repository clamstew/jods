/** What `jods/html/hydrate` takes over, and where new content goes afterwards. */
import { describe, expect, it } from "vitest";
import { html, render } from "../../html/hydrate";

const server = (text: string) => Object.assign(document.createElement("div"), { innerHTML: text });
/** The first drawing. Did it take over what is there? */
const adopt = (root: ParentNode, result: unknown): boolean => {
  const first = root.firstElementChild ?? root.firstChild;
  (result as any)[Symbol.for("jods.render")](root); // as an element does
  return (root.firstElementChild ?? root.firstChild) === first;
};

describe("after the server HTML was taken over", () => {
  it("new content stands in front of the space behind the hole", () => {
    const root = server("<p><b>A</b> <i>B</i></p>");
    const view = (x: unknown) => html`<p>${x} <i>B</i></p>`;
    const row = (x: string) => html`<b>${x}</b>`;
    expect(adopt(root, view([row("A")]))).toBe(true);
    render(root, view([row("A"), row("Z")]));
    expect(root.innerHTML).toBe("<p><b>A</b><b>Z</b> <i>B</i></p>");
  });

  it("an element with a new key stands where the old one was", () => {
    const root = server("<p><i>first</i><b>1</b> <i>B</i></p>");
    const view = (key: number) => html`<p><i>first</i><b key=${key}>${key}</b> <i>B</i></p>`;
    const b = root.querySelector("b");
    expect(adopt(root, view(1))).toBe(true);
    expect(root.querySelector("b")).toBe(b);
    render(root, view(2));
    expect(root.innerHTML).toBe("<p><i>first</i><b>2</b> <i>B</i></p>");
    expect(root.querySelector("b")).not.toBe(b);
  });

  it("rows that start with a hole can get rows in front of them", () => {
    const root = server("<ul><li>1</li><li>-</li><li>2</li><li>-</li></ul>");
    const view = (rows: number[]) => html`<ul>${rows.map((r) => html`${html`<li>${r}</li>`}<li key=${r}>-</li>`)}</ul>`;
    const [one, , two] = Array.from(root.querySelectorAll("li"));
    expect(adopt(root, view([1, 2]))).toBe(true);
    render(root, view([3, 2, 1]));
    expect(root.textContent).toBe("3-2-1-");
    expect([root.querySelectorAll("li")[2], root.querySelectorAll("li")[4]]).toEqual([two, one]);
  });

  it("new content can stand in front of a template that shows nothing", () => {
    const root = server("<p><b>1</b><i>B</i></p>");
    const view = (x: unknown) => html`<p>${[x, html``]}<i>B</i></p>`;
    expect(adopt(root, view(html`<b>1</b>`))).toBe(true);
    render(root, view(html`<u>2</u>`));
    expect(root.innerHTML).toBe("<p><u>2</u><i>B</i></p>");
  });

  it("content in a <foreignObject> is taken over too", () => {
    const root = server("<svg><foreignObject><div><b>1</b></div></foreignObject></svg>");
    const div = root.querySelector("div");
    const view = (x: unknown) => html`<svg><foreignObject>${html`<div>${x}</div>`}</foreignObject></svg>`;
    expect(adopt(root, view(html`<b>${1}</b>`))).toBe(true);
    expect(root.querySelector("div")).toBe(div);
    render(root, view(html`<u>2</u>`));
    expect([div!.innerHTML, root.querySelector("u")!.namespaceURI]).toEqual(["<u>2</u>", "http://www.w3.org/1999/xhtml"]);
  });

  it("keeps an element that was a hole when that element is hydrated into another root", () => {
    const b = document.createElement("b");
    b.textContent = "A";
    const one = document.createElement("div");
    render(one, html`<p>${b}</p>`);
    const two = document.createElement("div");
    two.append(b);
    expect(adopt(two, html`<b>A</b>`)).toBe(true);
    expect(two.querySelector("b")).toBe(b);
  });

  it("keeps app nodes when a setter hydrates another root during the outer pass", () => {
    const inner = document.createElement("div");
    inner.innerHTML = "<i>Z</i>";
    const tag = `x-nest-held-${Math.random().toString(36).slice(2)}`;
    customElements.define(
      tag,
      class extends HTMLElement {
        set go(_v: unknown) {
          (html`<i>Z</i>` as any)[Symbol.for("jods.render")](inner);
        }
      },
    );
    const root = document.createElement("div");
    root.innerHTML = `<ul><${tag}></${tag}><b id="mine">A</b></ul>`;
    const total = root.querySelector("#mine")!;
    const strings: any = [`<${tag} .go=`, `></${tag}>`];
    strings.raw = strings;
    expect(adopt(root, html`<ul>${html(strings, 1)}${html`<b>A</b>`}${total}</ul>`)).toBe(false);
    expect(root.innerHTML).toBe(`<ul><${tag}></${tag}><b>A</b><b id="mine">A</b></ul>`);
    expect(root.querySelector("#mine")).toBe(total);
    expect(inner.innerHTML).toBe("<i>Z</i>");
  });

  it("keeps outer marks when a nested hydrate throws and the setter catches it", () => {
    const inner = document.createElement("div");
    inner.innerHTML = "<i>Z</i>";
    const boom = {
      get getRootNode() {
        throw new Error("inner");
      },
    };
    const tag = `x-nest-throw-${Math.random().toString(36).slice(2)}`;
    customElements.define(
      tag,
      class extends HTMLElement {
        set go(_v: unknown) {
          try {
            (html`<i>${boom}</i>` as any)[Symbol.for("jods.render")](inner);
          } catch {
            /* the outer pass goes on */
          }
        }
      },
    );
    const root = document.createElement("div");
    root.innerHTML = `<ul><${tag}></${tag}><b id="mine">A</b></ul>`;
    const total = root.querySelector("#mine")!;
    const strings: any = [`<${tag} .go=`, `></${tag}>`];
    strings.raw = strings;
    expect(adopt(root, html`<ul>${html(strings, 1)}${html`<b>A</b>`}${total}</ul>`)).toBe(false);
    expect(root.innerHTML).toBe(`<ul><${tag}></${tag}><b>A</b><b id="mine">A</b></ul>`);
    expect(root.querySelector("#mine")).toBe(total);
  });

  it("replaces a manual tbody when a tr is hydrated into a div", () => {
    const root = document.createElement("div");
    const tbody = document.createElement("tbody");
    const tr = document.createElement("tr");
    tr.innerHTML = "<td>A</td>";
    tbody.append(tr);
    root.append(tbody);
    expect(adopt(root, html`<tr><td>A</td></tr>`)).toBe(false);
    expect(root.querySelector("tbody")).toBe(null);
    expect(root.innerHTML).toBe("<tr><td>A</td></tr>");
    expect(root.querySelector("tr")).not.toBe(tr);
  });
});
