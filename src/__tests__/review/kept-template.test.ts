// Found by an agent that tried something else: a template that the app makes only once
import { expect, it } from "vitest";
import { define } from "../../element";
import { html } from "../../html";
import { flush, store } from "../../index";

it("a template that the app keeps in a variable shows what its list has now", () => {
  const s = store({ title: "a", tags: ["one"] }), kept = html`<p>${s.tags}</p>`;
  define("x-kept", () => html`<h1>${s.title}</h1>${kept}<i class="in">${[kept]}</i>`);
  const el = document.body.appendChild(document.createElement("x-kept")), p = el.querySelector("p"), see = () => el.textContent;
  expect(see()).toBe("aoneone");
  s.tags.push("two"); flush();
  expect(see()).toBe("aonetwoonetwo");
  s.title = "b"; s.tags.pop(); flush();
  expect(see()).toBe("boneone");
  expect(el.querySelector("p")).toBe(p);
  el.remove();
});
