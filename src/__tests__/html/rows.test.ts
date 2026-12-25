import { afterEach, expect, it, vi } from "vitest";
import { computed, store } from "../..";
import { JodsElement } from "../../element";
import { html } from "../../html";

const tick = () => new Promise((done) => setTimeout(done));
let n = 0;
async function show(view: () => unknown, onrender?: () => void) {
  const tag = `row-test-${++n}`;
  let draws = 0;
  class El extends JodsElement {
    render() {
      draws++;
      return view() as any;
    }
  }
  if (onrender) (El.prototype as any).onrender = onrender;
  El.define(tag);
  const el = document.createElement(tag) as JodsElement;
  document.body.append(el);
  await tick();
  return { el, text: () => el.textContent!.replace(/\s+/g, ""), draws: () => draws };
}
const make = () => store({ q: "", rows: [1, 2, 3].map((id) => ({ id, t: `t${id}`, n: id })) });
afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it("a change in one row draws the whole list, so a row can use anything around it", async () => {
  const s = make();
  let k = 0;
  const line = (r: any) => html`<p>${++k}${r.t}</p>`;
  const x = await show(() => ((k = 0), html`${s.q}${s.rows.map(line)}`));
  s.q = "q";
  await tick();
  s.rows[2].t = "new";
  await tick();
  expect(x.text()).toBe("q1t12t23new");
});

it("a write that nothing shows does not draw an element with onrender() and a computed value", async () => {
  const s = store({ a: 1, b: 0 }), c = computed(() => s.a * 2);
  const x = await show(() => html`${c()}`, () => {});
  const draws = x.draws();
  s.b++;
  await tick();
  expect(x.draws()).toBe(draws);
  s.a++;
  await tick();
  expect(x.text()).toBe("4");
});
