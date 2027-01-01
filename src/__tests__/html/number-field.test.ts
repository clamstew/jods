import { describe, expect, it } from "vitest";
import { html, render } from "../../html";

describe("a number in a field", () => {
  const field = (now: string, n: any, type = "number", bad = false, inside = true, from: any = 1) => { // from: the bound value before this render
    const root = document.body.appendChild(document.createElement("div")), sets: any[] = [];
    const view = (x: any) => render(root, html`<input type=${type} .value=${x} />`);
    view(from);
    const el = root.querySelector("input")!;
    let text = now;
    Object.defineProperty(el, "value", { configurable: true, get: () => text, set: (x) => (sets.push(x), (text = String(x))) });
    if (bad) Object.defineProperty(el, "validity", { value: { badInput: true } });
    if (inside) el.focus();
    view(n);
    root.remove();
    return { sets, text };
  };
  it("keeps what somebody types as long as it is that number", () => {
    for (const [now, n] of [["1.", 1], ["1.0", 1], ["-0", 0], ["-0.", 0], ["-0", -0], ["05", 5], ["1e2", 100], ["0.50", 0.5]] as [string, number][])
      expect([now, field(now, n).sets]).toEqual([now, []]);
    expect(field("1.0", 1, "text").sets).toEqual([1]);
  });
  it("keeps a minus, for which the browser says that there is nothing", () => {
    expect(field("", NaN).sets).toEqual([]);
    expect(field("", 0, "number", true, true, 0).sets).toEqual([]);
  });
  it("writes 0 over a minus or 1e when the previous bound value was not 0", () => {
    expect(field("", 0, "number", true, true, 1).sets).toEqual([0]); // "-" : value is ""
    expect(field("", 0, "number", true, true, NaN).sets).toEqual([0]); // "1e" after valueAsNumber stored NaN
    expect(field("", 0, "range", true, true, 5).sets).toEqual([0]);
  });
  it("keeps a minus or 1e when a 0 is written and the previous bound value was also 0", () => {
    expect(field("", 0, "number", true, true, 0).sets).toEqual([]);
    expect(field("", 0, "range", true, true, 0).sets).toEqual([]);
  });
  it("does not keep incomplete text in text or search fields", () => {
    expect(field("abc", NaN, "text").sets).toEqual([NaN]);
    expect(field("  ", 0, "text").sets).toEqual([0]);
    expect(field("abc", NaN, "search").sets).toEqual([NaN]);
    expect(field("  ", 0, "search").sets).toEqual([0]);
    expect(field("", 0, "text", true).sets).toEqual([0]);
    expect(field("", 0, "search", true).sets).toEqual([0]);
  });
  it("does not write NaN again, as that takes a minus away in valueAsNumber", () => {
    const root = document.body.appendChild(document.createElement("div")), sets: number[] = [];
    const view = (n: number) => render(root, html`<input type="number" .valueAsNumber=${n} />`);
    view(1);
    root.querySelector("input")!.focus();
    let now = NaN; // somebody typed "-"
    Object.defineProperty(root.querySelector("input")!, "valueAsNumber", { get: () => now, set: (n) => sets.push((now = n)) });
    view(NaN);
    view(NaN);
    expect(sets).toEqual([]);
    view(-5);
    expect(sets).toEqual([-5]);
    view(NaN);
    root.querySelector("input")!.blur();
    view(NaN); // a button has emptied it
    expect(sets).toEqual([-5, NaN, NaN]);
    root.remove();
  });
  it("shows the number when nobody is in the field: a button has set it to 0", () => {
    expect(field("", 0, "number", true, false).sets).toEqual([0]); // a "-" stands there
    expect(field("  ", 0, "text", false, false).sets).toEqual([0]);
    expect(field("", NaN, "text", false, false).sets).toEqual([NaN]);
  });
  it("shows a 0 at the first render, also where the template has a line break", () => {
    const root = document.createElement("div");
    render(root, html`<output .value=${0}>
    </output>`);
    expect(root.querySelector("output")!.value).toBe("0");
  });
  it("shows another number", () => {
    expect(field("1.0", 2).sets).toEqual([2]);
    expect(field("", 0).sets).toEqual([0]);
    expect(field("", 7, "number", true).sets).toEqual([7]);
    expect(field("abc", 1, "text").sets).toEqual([1]);
    expect(field("1.0", "1").sets).toEqual(["1"]);
  });
});
