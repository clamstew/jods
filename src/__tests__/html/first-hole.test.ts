import { afterEach, expect, it } from "vitest";
import { store } from "../..";
import { JodsElement } from "../../element";
import { html } from "../../html";

const tick = () => new Promise((done) => setTimeout(done));
let n = 0;
async function show(view: () => unknown) {
  const tag = `first-hole-${++n}`;
  class El extends JodsElement {
    render() {
      return view() as any;
    }
  }
  El.define(tag);
  const el = document.createElement(tag);
  document.body.append(el);
  await tick();
  return el;
}
afterEach(() => document.body.replaceChildren());

// What is in a hole of the outermost template may leave: the nodes around it stay.
it.each([true, false])("a field stays when what stood next to it goes away and comes back (there at first: %s)", async (at) => {
  const s = store({ on: at });
  const el = await show(() => html`${s.on && html`<b>x</b>`}<input />${s.on && "text"}`);
  const field = el.querySelector("input")!;
  field.value = "typed";
  field.focus();
  for (let i = 0; i < 3; i++) {
    s.on = !s.on;
    await tick();
    expect(el.querySelector("input")).toBe(field);
    expect(el.querySelectorAll("b")).toHaveLength(s.on ? 1 : 0);
  }
  expect(document.activeElement).toBe(field);
  expect(field.value).toBe("typed");
});

it("a field stays when a row of the first drawing is deleted", async () => {
  const s = store({ rows: [1, 2, 3], q: 0 });
  const el = await show(() => html`${s.rows.map((r) => html`<p key=${r}>${r}</p>`)}<input title=${s.q} />`);
  const field = el.querySelector("input")!, last = el.querySelectorAll("p")[2];
  s.rows.splice(0, 1);
  await tick();
  s.q++;
  await tick();
  expect(el.querySelector("input")).toBe(field);
  expect(el.querySelectorAll("p")[1]).toBe(last);
  s.rows.length = 0;
  await tick();
  s.rows.push(7);
  await tick();
  expect(el.querySelector("input")).toBe(field);
  expect(el.textContent).toBe("7");
});

it("a template that is only a hole shows again after its content was emptied", async () => {
  const s = store({ rows: [1, 2] });
  const el = await show(() => html`${s.rows.map((r) => html`<p>${r}</p>`)}`);
  s.rows.length = 0;
  await tick();
  expect(el.textContent).toBe("");
  s.rows.push(3);
  await tick();
  expect(el.textContent).toBe("3");
  el.textContent = "someone else";
  s.rows.push(4);
  await tick();
  expect(el.textContent).toBe("34");
});
