/** Rows of a plain `.map()` draw alone: what runs, and what happens when a row uses something jods cannot see. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { store } from "../../core";
import { JodsElement, define } from "../../element";
import { html } from "../../html";

const tick = () => new Promise((r) => setTimeout(r));
let n = 0;
const show = async (render: (el: any) => unknown, fields: object = {}) => {
  const tag = "map-rows-" + ++n;
  define(tag, class extends JodsElement { render() { return render(this) as any; } });
  const el: any = Object.assign(document.createElement(tag), fields);
  document.body.append(el);
  await tick();
  return el;
};
const rows = () => store({ rows: [1, 2, 3].map((id) => ({ id, label: "nut " + id, n: id })), title: "T" });
afterEach(() => (document.body.replaceChildren(), vi.restoreAllMocks(), vi.unstubAllEnvs()));
const live = () => vi.stubEnv("NODE_ENV", "production"); // without the second look of development

describe("rows of map() draw alone", () => {
  it("runs one row for a change in one row, and all for a change around them", async () => {
    live();
    const s = rows(), ran: number[] = [];
    const el = await show(() => html`${s.title}${s.rows.map((r) => (ran.push(r.id), html`<p key=${r.id}>${r.label}</p>`))}`);
    ran.length = 0;
    s.rows[2].label = "x";
    await tick();
    expect(new Set(ran)).toEqual(new Set([2, 3])); // the row above is run to see if rows are pure
    expect(el.querySelectorAll("p")[2].textContent).toBe("x");
    ran.length = 0;
    s.title = "U";
    await tick();
    expect(ran).toEqual([1, 2, 3]);
  });
  it("draws everything when a plain field changed too", async () => {
    live();
    const s = rows();
    const el = await show((el) => html`${s.rows.map((r) => html`<p>${r.id === el.editing ? "edit" : r.label}</p>`)}`, { editing: 1 });
    el.editing = 0;
    s.rows[2].label = "x"; // no update(): this worked before, because everything was drawn
    await tick();
    expect(el.textContent).toBe("nut 1nut 2x");
  });
  it("never draws a row alone when a field holds an object that can change inside", async () => {
    live();
    const s = rows();
    const el = await show((el) => html`${s.rows.map((r) => html`<p>${el.open.has(r.id) ? "open" : r.label}</p>`)}`, { open: new Set([1]) });
    el.open.clear();
    s.rows[2].label = "x";
    await tick();
    expect(el.textContent).toBe("nut 1nut 2x");
  });
  it("draws everything for a running total", async () => {
    live();
    const s = rows();
    const el = await show(() => { let sum = 0; return html`${s.rows.map((r) => html`<p>${(sum += r.n)}</p>`)}`; });
    s.rows[0].n = 10;
    await tick();
    expect(el.textContent).toBe("101215");
    s.rows[2].n = 0;
    await tick();
    expect(el.textContent).toBe("101212");
  });
  it("known gap: a variable of the module that changes without update()", async () => {
    let editing = 1;
    const s = rows(), warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const draw = () => html`${s.rows.map((r) => html`<p>${r.id === editing ? "edit" : r.label}</p>`)}`;
    const dev = await show(draw);
    editing = 0;
    s.rows[2].label = "x";
    await tick();
    expect(warn).toHaveBeenCalledTimes(1); // development says so, and draws it right
    expect(dev.textContent).toBe("nut 1nut 2x");
    live();
    editing = 1;
    const prod = await show(draw);
    editing = 0;
    s.rows[2].label = "y";
    await tick();
    expect(prod.textContent).toBe("editnut 2y"); // 4.5: "nut 1nut 2y"
  });
  it("difference: typed text in another row stays", async () => {
    live();
    const s = rows();
    const el = await show(() => html`${s.rows.map((r) => html`<input .value=${r.label}>`)}`);
    const inputs = el.querySelectorAll("input");
    inputs[0].value = "typed";
    s.rows[2].label = "x";
    await tick();
    expect(inputs[0].value).toBe("typed"); // 4.5 sets it back to "nut 1"
    expect(inputs[2].value).toBe("x");
  });
});
