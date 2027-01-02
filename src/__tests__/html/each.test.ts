import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { store } from "../..";
import { NODE } from "../../core/store/engine";
import { JodsElement } from "../../element";
import { each, html, render } from "../../html";

const tick = () => new Promise((done) => setTimeout(done));
let n = 0;

type Item = { id: number; label: string; nest?: { t: string } };

const make = (count = 4): Item[] =>
  Array.from({ length: count }, (_, i) => ({ id: i + 1, label: "t" + (i + 1) }));

/** Seven keeps listeners on the store, not on the row node. */
const heard = (row: object): number => (row as any)[NODE].s.w.size;

async function show(view: () => unknown) {
  const tag = `each-test-${++n}`;
  let draws = 0;
  class El extends JodsElement {
    render() {
      draws++;
      return view() as any;
    }
  }
  El.define(tag);
  const el = document.createElement(tag) as JodsElement;
  document.body.append(el);
  await tick();
  return { el, draws: () => draws, text: () => el.textContent!.replace(/\s+/g, "") };
}

describe("jods/html each()", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("creates one node for each item", async () => {
    const s = store({ rows: make(3) });
    const x = await show(() => html`<ul>${each(s.rows, (r) => r.id, (r) => html`<li key=${r.id}>${r.label}</li>`)}</ul>`);
    expect(x.text()).toBe("t1t2t3");
    expect(x.el.querySelectorAll("li")).toHaveLength(3);
  });

  it("updates one row without waking the parent or the other rows", async () => {
    const s = store({ rows: make(3) });
    const rowDraws = [0, 0, 0];
    const x = await show(
      () =>
        html`<ul>${each(
          s.rows,
          (r) => r.id,
          (r) => {
            rowDraws[r.id - 1]++;
            return html`<li key=${r.id}>${r.label}</li>`;
          }
        )}</ul>`
    );
    const parent = x.draws();
    const before = [...rowDraws];
    s.rows[1].label = "zz";
    await tick();
    expect(x.draws()).toBe(parent);
    expect(rowDraws[0]).toBe(before[0]);
    expect(rowDraws[1]).toBe(before[1] + 1);
    expect(rowDraws[2]).toBe(before[2]);
    expect(x.text()).toBe("t1zzt3");
  });

  it("updates every row on a bulk write", async () => {
    const s = store({ rows: make(3) });
    const x = await show(() => html`<ul>${each(s.rows, (r) => r.id, (r) => html`<li key=${r.id}>${r.label}</li>`)}</ul>`);
    for (const row of s.rows) row.label += "!";
    await tick();
    expect(x.text()).toBe("t1!t2!t3!");
  });

  it("swaps two rows and keeps their nodes", async () => {
    const s = store({ rows: make(4) });
    const rowDraws = [0, 0, 0, 0];
    const x = await show(
      () =>
        html`<ul>${each(
          s.rows,
          (r) => r.id,
          (r) => {
            rowDraws[r.id - 1]++;
            return html`<li key=${r.id}>${r.label}</li>`;
          }
        )}</ul>`
    );
    const lis = Array.from(x.el.querySelectorAll("li"));
    const before = [...rowDraws];
    const one = s.rows[1];
    s.rows[1] = s.rows[2];
    s.rows[2] = one;
    await tick();
    const now = Array.from(x.el.querySelectorAll("li"));
    expect(now[1]).toBe(lis[2]);
    expect(now[2]).toBe(lis[1]);
    expect(x.text()).toBe("t1t3t2t4");
    expect(rowDraws).toEqual(before);
  });

  it("reverses the list", async () => {
    const s = store({ rows: make(4) });
    const x = await show(() => html`<ul>${each(s.rows, (r) => r.id, (r) => html`<li key=${r.id}>${r.label}</li>`)}</ul>`);
    const lis = Array.from(x.el.querySelectorAll("li"));
    s.rows.reverse();
    await tick();
    expect(x.text()).toBe("t4t3t2t1");
    expect(Array.from(x.el.querySelectorAll("li"))).toEqual([lis[3], lis[2], lis[1], lis[0]]);
  });

  it("filters and clears, and drops row watchers", async () => {
    const s = store({ rows: make(4) });
    const gone = s.rows[1];
    const kept = s.rows[0];
    const x = await show(() => html`<ul>${each(s.rows, (r) => r.id, (r) => html`<li key=${r.id}>${r.label}</li>`)}</ul>`);
    const mounted = heard(kept);
    expect(mounted).toBeGreaterThan(0);
    s.rows = s.rows.filter((r) => r.id !== 2);
    await tick();
    expect(x.text()).toBe("t1t3t4");
    expect(heard(gone)).toBe(mounted - 1);
    s.rows = [];
    await tick();
    expect(x.el.querySelectorAll("li")).toHaveLength(0);
    expect(heard(gone)).toBe(0);
  });

  it("keeps focus in a row that moves", async () => {
    const s = store({ rows: make(3) });
    const x = await show(
      () => html`<ul>${each(s.rows, (r) => r.id, (r) => html`<li key=${r.id}><input id=${"i" + r.id} /></li>`)}</ul>`
    );
    const input = x.el.querySelector<HTMLInputElement>("#i2")!;
    input.focus();
    input.setSelectionRange(0, 0);
    s.rows.reverse();
    await tick();
    expect(document.activeElement).toBe(input);
    expect(x.el.querySelector("#i2")).toBe(input);
  });

  it("follows a nested store on the row", async () => {
    const s = store({ rows: [{ id: 1, label: "a", nest: { t: "in" } }] });
    const x = await show(
      () => html`<ul>${each(s.rows, (r) => r.id, (r) => html`<li key=${r.id}>${r.nest!.t}</li>`)}</ul>`
    );
    expect(x.text()).toBe("in");
    s.rows[0].nest!.t = "out";
    await tick();
    expect(x.text()).toBe("out");
  });

  it("drops row watchers when the element leaves the page", async () => {
    const s = store({ rows: make(2) });
    const row = s.rows[0];
    const x = await show(() => html`<ul>${each(s.rows, (r) => r.id, (r) => html`<li key=${r.id}>${r.label}</li>`)}</ul>`);
    expect(heard(row)).toBeGreaterThan(0);
    x.el.remove();
    await tick();
    expect(heard(row)).toBe(0);
  });

  it("also draws with render() and no element", () => {
    const root = document.createElement("div");
    const rows = make(2);
    render(root, html`<p>${each(rows, (r) => r.id, (r) => html`<b key=${r.id}>${r.label}</b>`)}</p>`);
    expect(root.textContent).toBe("t1t2");
    rows[0].label = "zz";
    render(root, html`<p>${each(rows, (r) => r.id, (r) => html`<b key=${r.id}>${r.label}</b>`)}</p>`);
    expect(root.textContent).toBe("zzt2");
  });
});
