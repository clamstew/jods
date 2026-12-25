/**
 * Client `jods/html` and `jods/html/hydrate` share one template/DOM runtime.
 * These checks cover client render, SSR adoption, and importing both together.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { html as clientHtml, render as clientRender } from "../../html";
import { html as hydrateHtml, render as hydrateRender } from "../../html/hydrate";

describe("jods/html shared runtime", () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
  });

  it("updates client templates in place across renders", () => {
    const view = (n: number) => clientHtml`<p class="n${n}">${n}</p>`;
    clientRender(root, view(1));
    const p = root.querySelector("p")!;
    expect(p.textContent).toBe("1");
    clientRender(root, view(2));
    expect(root.querySelector("p")).toBe(p);
    expect(p.textContent).toBe("2");
    expect(p.className).toBe("n2");
  });

  it("adopts matching SSR markup via the hydrate render protocol, then patches", () => {
    root.innerHTML = `<button class="go">0</button>`;
    const button = root.querySelector("button")!;
    let n = 0;
    const view = () => hydrateHtml`<button class="go" @click=${() => n++}>${n}</button>`;
    const paint = Symbol.for("jods.render");
    // hyd=1: adopt existing SSR nodes (same path JodsElement uses).
    expect((view() as any)[paint](root, 1)).toBe(true);
    expect(root.querySelector("button")).toBe(button);
    expect(button.textContent).toBe("0");
    n = 3;
    hydrateRender(root, view());
    expect(root.querySelector("button")).toBe(button);
    expect(button.textContent).toBe("3");
    button.click();
    expect(n).toBe(4);
  });

  it("keeps client and hydrate results working when both modules are loaded", () => {
    const a = document.createElement("div");
    const b = document.createElement("div");
    document.body.append(a, b);
    clientRender(a, clientHtml`<span>${"client"}</span>`);
    hydrateRender(b, hydrateHtml`<span>${"hydrate"}</span>`);
    expect(a.textContent).toBe("client");
    expect(b.textContent).toBe("hydrate");
    clientRender(a, clientHtml`<span>${"c2"}</span>`);
    hydrateRender(b, hydrateHtml`<span>${"h2"}</span>`);
    expect(a.textContent).toBe("c2");
    expect(b.textContent).toBe("h2");
  });

  it("rejects lookalike objects from either entry's render()", () => {
    const real = clientHtml`<i>x</i>`;
    for (const fake of [{ strings: real.strings, values: [] }, { ...real }, null]) {
      expect(() => clientRender(root, fake as never)).toThrow(TypeError);
      expect(() => hydrateRender(root, fake as never)).toThrow(TypeError);
    }
  });
});
