/** Compile-time check: live functions in jods/h. */
import { expect, it } from "vitest";
import { JodsElement } from "../../element";
import { h } from "../../h";
import { store } from "../../index";

it("types live children and props", () => {
  const s = store({ n: 0, open: true, items: [{ id: 1, text: "a" }] });
  class El extends JodsElement {
    render() {
      const input = h("input", { ".value": () => s.n, oninput: () => input.value });
      const typed: HTMLInputElement = input;
      return [
        typed,
        h("b", { hidden: () => !s.open }, "n ", () => s.n, () => s.open && h("i")),
        h("ul", null, () => s.items.map((x) => h("li", null, () => x.text))),
      ];
    }
  }
  // @ts-expect-error an object is not a child
  const bad = () => h("b", null, () => ({ a: 1 }));
  // @ts-expect-error neither is a function with an argument
  const bad2 = () => h("b", null, (_e: Event) => "x");
  expect([El, bad, bad2]).toHaveLength(3);
});
