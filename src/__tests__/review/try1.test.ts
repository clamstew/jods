import { expect, it, vi } from "vitest";
import { store, flush, computed } from "../../index";
import { html, render } from "../../html";
import { define, JodsElement } from "../../element";

it("shows a list of texts from the store after push", () => {
  const s = store({ tags: ["a", "b"] });
  define("t-tags", () => html`<p>${s.tags}</p>`);
  const el = document.createElement("t-tags");
  document.body.append(el);
  expect(el.textContent).toBe("ab");
  s.tags.push("c");
  flush();
  expect(el.textContent).toBe("abc");
});

it("the same array changed in place", () => {
  const root = document.createElement("div");
  const rows = ["a"];
  const view = () => html`<p>${rows}</p>`;
  render(root, view());
  rows.push("b");
  render(root, view());
  expect(root.textContent).toBe("ab");
});
