import { afterEach, expect, it, vi } from "vitest";
import { computed, store } from "../..";
import { JodsElement } from "../../element";
import { html, row } from "../../html";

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

it("a change in one row draws only that row", async () => {
  const s = make(), calls: number[] = [];
  const line = row((r: any) => (calls.push(r.id), html`<p key=${r.id}>${r.t}</p>`));
  const x = await show(() => html`${s.q}${s.rows.map(line)}`);
  s.q = "q";
  await tick();
  const p = x.el.querySelectorAll("p")[1], draws = x.draws();
  calls.length = 0;
  s.rows[1].t = "new";
  await tick();
  expect(x.text()).toBe("qt1newt3");
  expect(calls[0]).toBe(2); // development asks the others once more, to compare
  expect(x.draws()).toBe(draws);
  expect(x.el.querySelectorAll("p")[1]).toBe(p);
  s.rows.reverse();
  await tick();
  expect(x.text()).toBe("qt3newt1");
  s.rows.pop();
  s.rows[0].t = "a";
  await tick();
  expect(x.text()).toBe("qanew");
});

it("without row() the rows are always drawn with the list", async () => {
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

it("rows hear of other stores and computed values, and get the index", async () => {
  const s = make(), other = store({ on: true });
  const sum = computed(() => s.rows.reduce((a, r) => a + r.n, 0));
  const line = row((r: any, i: number) => html`<p>${i}:${other.on ? sum() : "-"}</p>`);
  const x = await show(() => html`${s.q}${s.rows.filter((r) => r.n).map(line)}`);
  s.q = "q";
  await tick();
  other.on = false;
  await tick();
  expect(x.text()).toBe("q0:-1:-2:-");
  other.on = true;
  s.rows[0].n = 5;
  await tick();
  expect(x.text()).toBe("q0:101:102:10");
  s.rows.shift();
  await tick();
  expect(x.text()).toBe("q0:51:5");
});

it("onrender() still runs after every change that shows", async () => {
  const s = make(), ran = vi.fn();
  const x = await show(() => html`${s.q}${s.rows.map(line)}`, ran);
  s.q = "q";
  await tick();
  ran.mockClear();
  s.rows[0].t = "new";
  await tick();
  expect(x.text()).toBe("qnewt2t3");
  expect(ran).toHaveBeenCalledTimes(1);
});
const line = row((r: any) => html`<p>${r.t}</p>`);

it("outside of an element it is the plain function", () => {
  expect((row((x: number, i: number) => x * 10 + i) as any)(4, 2)).toBe(42);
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

it("in development it names a function that uses something outside of a store", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const s = make();
  let k = 0;
  const counted = row(function counted() { return html`<p>${++k}</p>`; } as any);
  await show(() => ((k = 0), html`${s.q}${s.rows.map(counted as any)}`));
  s.q = "q";
  await tick();
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0][0]).toContain("counted");
});

it("a function that uses the list as third argument works, and never shows old values", async () => {
  const s = make();
  const line = row((r: any, i: number, all: any[]) => html`<li key=${r.id}>${i + 1}/${all.length} ${all[i - 1]?.t ?? "-"}</li>`);
  const { text } = await show(() => html`${s.rows.map(line)}`);
  expect(text()).toBe("1/3-2/3t13/3t2");
  s.rows[0].t = "x";
  await tick();
  expect(text()).toBe("1/3-2/3x3/3t2");
  s.rows.push({ id: 4, t: "t4", n: 4 });
  await tick();
  expect(text()).toBe("1/4-2/4x3/4t24/4t3");
});
