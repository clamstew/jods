/** A Symbol used as text shows as Symbol(description) and does not throw. */
import { describe, expect, it } from "vitest";
import { html, render } from "../../html";
import { html as hydrateHtml, render as hydrateRender } from "../../html/hydrate";

const mark = Symbol("x");
const shown = "Symbol(x)";

describe.each([
  ["html", html, render],
  ["html/hydrate", hydrateHtml as unknown as typeof html, hydrateRender as unknown as typeof render],
] as const)("%s", (_, make, draw) => {
  it("shows a Symbol in a text slot", () => {
    const root = document.createElement("div");
    expect(() => draw(root, make`<p>${mark}</p>`)).not.toThrow();
    expect(root.textContent).toBe(shown);
  });

  it("shows a Symbol in a list", () => {
    const root = document.createElement("div");
    expect(() => draw(root, make`<p>${[mark]}</p>`)).not.toThrow();
    expect(root.textContent).toBe(shown);
  });

  it("shows a Symbol in an attribute", () => {
    const root = document.createElement("div");
    expect(() => draw(root, make`<p class="row ${mark}"></p>`)).not.toThrow();
    expect(root.querySelector("p")!.getAttribute("class")).toBe(`row ${shown}`);
  });
});
