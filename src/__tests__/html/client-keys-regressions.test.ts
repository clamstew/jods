/**
 * Client key remount and nested mount regressions.
 * Hydrate shares the runtime and must keep the same page result.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { html, render } from "../../html";
import { html as hydrateHtml, render as hydrateRender } from "../../html/hydrate";
import { flush } from "../../index";

const both: [string, typeof html, typeof render][] = [
  ["html", html, render],
  ["hydrate", hydrateHtml as unknown as typeof html, hydrateRender as unknown as typeof render],
];

describe.each(both)("client key and nested mount, with %s", (name, html, render) => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
  });

  it("remounts a keyed SVG element inside an HTML template", () => {
    const view = (id: number, r: number) =>
      html`<div><svg><g key=${id}><circle r=${r}></circle></g></svg></div>`;
    render(root, view(1, 5));
    const first = root.querySelector("g");
    flush();
    expect(root.querySelector("circle")!.getAttribute("r")).toBe("5");
    render(root, view(2, 10));
    flush();
    expect(root.querySelector("circle")!.getAttribute("r")).toBe("10");
    expect(root.querySelector("g")).not.toBe(first);
  });

  it("keeps a child that moved from one custom-element row to the next", () => {
    const tag = "x-probe-keys";
    if (!customElements.get(tag)) customElements.define(tag, class extends HTMLElement {});
    const shared = document.createElement("span");
    shared.textContent = "shared";
    const view = (rows: { id: number; child: Node | null }[]) =>
      render(
        root,
        html`<div>${rows.map((r) => html`<x-probe-keys key=${r.id}></x-probe-keys>${r.child}`)}</div>`
      );
    view([
      { id: 1, child: shared },
      { id: 2, child: null },
    ]);
    view([
      { id: 1, child: null },
      { id: 2, child: shared },
    ]);
    view([{ id: 2, child: shared }]);
    flush();
    expect(root.contains(shared)).toBe(true);
    expect(root.querySelector("span")).toBe(shared);
    expect(root.textContent).toContain("shared");
  });

  it("puts text back when that text node was moved out of its hole", () => {
    render(root, html`<p>${"a"}</p>`);
    const text = Array.from(root.querySelector("p")!.childNodes).find((n) => n.nodeType == 3)!;
    document.body.append(text);
    render(root, html`<p>${"b"}</p>`);
    flush();
    expect(root.querySelector("p")!.textContent).toBe("b");
    expect(text.textContent).toBe("a");
  });
});
