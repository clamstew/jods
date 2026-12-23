/**
 * PROTOTYPE tests for memo(key, deps, fn) in jods/html: a keyed child that
 * skips its template function while deps are unchanged and repaints itself
 * when a store key it read changes.
 */
import { describe, it, expect } from "vitest";
import { store } from "../../core";
import { html, render, memo } from "../../html";

const tick = () => new Promise<void>((r) => queueMicrotask(r));
const shown = (el: Element) => el.innerHTML.replace(/<!--.*?-->/g, "");

describe("jods/html memo prototype", () => {
  it("skips the row function while deps are the same and keeps nodes by key", () => {
    const root = document.createElement("div");
    let runs = 0;
    const view = (rows: { id: number; t: string }[]) =>
      html`<ul>${rows.map((r) =>
        memo(r.id, [r], () => (runs++, html`<li>${r.t}</li>`))
      )}</ul>`;
    const a = { id: 1, t: "a" };
    const b = { id: 2, t: "b" };
    const c = { id: 3, t: "c" };
    render(root, view([a, b, c]));
    expect(runs).toBe(3);
    const [la, lb, lc] = Array.from(root.querySelectorAll("li"));
    render(root, view([c, b, a]));
    expect(runs).toBe(3);
    expect(Array.from(root.querySelectorAll("li"))).toEqual([lc, lb, la]);
    render(root, view([c, { id: 2, t: "B" }]));
    expect(runs).toBe(4);
    expect(shown(root)).toBe("<ul><li>c</li><li>B</li></ul>");
    expect(root.querySelectorAll("li")[1]).toBe(lb);
  });

  it("repaints only the row whose store key changed, without the outer render", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const s = store({ rows: [{ id: 1, t: "a" }, { id: 2, t: "b" }] });
    let outer = 0;
    const runs: number[] = [];
    const view = () => (
      outer++,
      html`<ul>${s.rows.map((r) => {
        const id = r.id;
        return memo(id, [r], () => (runs.push(id), html`<li>${r.t}</li>`));
      })}</ul>`
    );
    render(root, view());
    expect(runs).toEqual([1, 2]);
    s.rows[1].t = "B";
    await tick();
    expect(outer).toBe(1);
    expect(runs).toEqual([1, 2, 2]);
    expect(shown(root)).toBe("<ul><li>a</li><li>B</li></ul>");
    root.remove();
  });

  it("stops tracking a removed row", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const s = store({ rows: [{ id: 1, t: "a" }] });
    const gone = s.rows[0];
    let runs = 0;
    const view = (rows: typeof s.rows) =>
      html`<ul>${rows.map((r) => memo(r.id, [r], () => (runs++, html`<li>${r.t}</li>`)))}</ul>`;
    render(root, view(s.rows));
    render(root, view([] as unknown as typeof s.rows));
    gone.t = "z";
    await tick();
    expect(runs).toBe(1);
    expect(shown(root)).toBe("<ul></ul>");
    root.remove();
  });
});
