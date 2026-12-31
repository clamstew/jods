import { expect, it } from "vitest";
import { store } from "../../index";
import { html, render } from "../../html";

const sends = (root: Element, name: string) => new FormData(root.querySelector("form")!).get(name);

it("a <select> shows and sends the value of the store when its options change in the same drawing", () => {
  const cities: Record<string, string[]> = { ch: ["Bern", "Basel"], it: ["Milan", "Rome"], none: [] };
  const s = store({ country: "ch", city: "Bern" }), root = document.body.appendChild(document.createElement("div"));
  const draw = () => render(root, html`<form><select name="city" value=${s.city}>${cities[s.country].map((x) => html`<option key=${x}>${x}</option>`)}</select></form>`);
  draw();
  expect(sends(root, "city")).toBe("Bern");
  s.country = "it";
  s.city = "Rome";
  draw();
  expect(sends(root, "city")).toBe("Rome"); // was "Milan": the browser takes the first one when the chosen one goes away
  s.country = "none";
  draw();
  expect(sends(root, "city")).toBe(null);
  s.country = "it";
  draw();
  expect(sends(root, "city")).toBe("Rome");
  root.remove();
});

it("what somebody has chosen stays when something else is drawn", () => {
  const s = store({ size: "XXL", n: 0, sizes: ["s", "m"] }), root = document.createElement("div");
  const draw = () => render(root, html`<select value=${s.size}>${s.sizes.map((x) => html`<option>${x}</option>`)}</select>${s.n}`);
  draw();
  const select = root.querySelector("select")!;
  select.value = "m";
  s.n++;
  draw();
  s.sizes.push("l");
  draw();
  expect(select.value).toBe("m");
  s.size = "l";
  draw();
  expect(select.value).toBe("m"); // it was chosen by a person: the store does not take it away
  select.value = "l";
  draw();
  s.size = "s";
  draw();
  expect(select.value).toBe("s"); // it shows what the store has again, so it follows
});

it("a list that is used directly shows what was added to it", () => {
  const s = store({ tags: ["a"] }), root = document.createElement("div"), draw = () => render(root, html`<p>${s.tags}</p>`);
  draw();
  const text = root.querySelector("p")!.firstChild;
  s.tags.push("b");
  draw();
  expect([root.textContent, root.querySelector("p")!.firstChild === text]).toEqual(["ab", true]);
  const list = ["x"], plain = () => render(root, html`<p>${list}</p>`);
  plain();
  list.push("y");
  plain();
  expect(root.textContent).toBe("xy");
});
