// What docs/guides/web-components.md says about <select multiple>
import { expect, it } from "vitest";
import { flush, store } from "../../index";
import { define } from "../../element";
import { html } from "../../html";

it("a <select multiple> follows the store, and the store follows it", () => {
  const s = store({ tags: ["a", "c"], all: ["a", "b", "c"] });
  define("tags-field", () => html`<select multiple @change=${(event: any) => (s.tags = Array.from(event.target.selectedOptions, (o: any) => o.value))}>
    ${s.all.map((tag) => html`<option .selected=${s.tags.includes(tag)}>${tag}</option>`)}
  </select>`);
  const el = document.body.appendChild(document.createElement("tags-field")), field = el.querySelector("select")!;
  const shown = () => Array.from(field.selectedOptions, (o) => o.value).join();
  expect(shown()).toBe("a,c");
  field.options[1].selected = true;
  field.dispatchEvent(new Event("change", { bubbles: true }));
  flush();
  expect([s.tags.join(), shown()]).toEqual(["a,b,c", "a,b,c"]);
  s.tags.shift();
  s.all.unshift("d");
  flush();
  expect(shown()).toBe("b,c");
  el.remove();
});
