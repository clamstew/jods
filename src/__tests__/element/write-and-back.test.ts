import { afterEach, expect, it } from "vitest";
import { computed, store } from "../..";
import { JodsElement } from "../../element";
import { html, row } from "../../html";

const tick = () => new Promise((done) => setTimeout(done));
let n = 0;
afterEach(() => document.body.replaceChildren());

// The field shows more than the store has, so the element must draw, also when the store is as before.
const s = store({ q: "abc", many: Array.from({ length: 200 }, (_, id) => ({ id })) });
const upper = computed(() => s.q.toUpperCase());
const cut = (e: any) => {
  s.q = e.target.value;
  s.q = s.q.slice(0, 3);
};
const field = (item: any) => html`<input .value=${item.q} @input=${cut} />`;
const alone = row(field as any) as any;
it.each([
  ["", () => field(s)],
  [" and a computed value of it", () => html`${upper()}${field(s)}`],
  [" and a long list", () => html`${s.many.map((r) => html`<i>${r.id}</i>`)}${field(s)}`],
  [" in a row that is drawn alone", () => html`${[s].map(alone)}`],
])("a handler that writes the text and then a part of it corrects the field: an element with a field%s", async (_, view) => {
  const tag = `write-back-${++n}`;
  class El extends JodsElement {
    render() {
      return view() as any;
    }
  }
  El.define(tag);
  const el = document.createElement(tag) as JodsElement;
  document.body.append(el);
  await tick();
  el.update();
  await tick();
  for (let i = 0; i < 2; i++) {
    const input = el.querySelector("input")!;
    input.value = "abcd";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(input.value).toBe("abc");
  }
});
