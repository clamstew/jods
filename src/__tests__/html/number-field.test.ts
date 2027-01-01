import { describe, expect, it } from "vitest";
import { html, render } from "../../html";

describe("a number in a field", () => {
  const field = (now: string, n: any, type = "number", bad = false) => {
    const root = document.createElement("div"), sets: any[] = [];
    const view = (x: any) => render(root, html`<input type=${type} .value=${x} />`);
    view(1);
    const el = root.querySelector("input")!;
    let text = now;
    Object.defineProperty(el, "value", { configurable: true, get: () => text, set: (x) => (sets.push(x), (text = String(x))) });
    if (bad) Object.defineProperty(el, "validity", { value: { badInput: true } });
    view(n);
    return { sets, text };
  };
  it("keeps what somebody types as long as it is that number", () => {
    for (const [now, n] of [["1.", 1], ["1.0", 1], ["-0", 0], ["-0.", 0], ["-0", -0], ["05", 5], ["1e2", 100], ["0.50", 0.5]] as [string, number][])
      expect([now, field(now, n).sets]).toEqual([now, []]);
    expect(field("1.0", 1, "text").sets).toEqual([]);
  });
  it("keeps a minus, for which the browser says that there is nothing", () => {
    expect(field("", NaN).sets).toEqual([]);
    expect(field("", 0, "number", true).sets).toEqual([]);
  });
  it("does not write NaN again, as that takes a minus away in valueAsNumber", () => {
    const root = document.createElement("div"), sets: number[] = [];
    const view = (n: number) => render(root, html`<input type="number" .valueAsNumber=${n} />`);
    view(1);
    let now = NaN; // somebody typed "-"
    Object.defineProperty(root.querySelector("input")!, "valueAsNumber", { get: () => now, set: (n) => sets.push((now = n)) });
    view(NaN);
    view(NaN);
    expect(sets).toEqual([]);
    view(-5);
    expect(sets).toEqual([-5]);
  });
  it("shows another number", () => {
    expect(field("1.0", 2).sets).toEqual([2]);
    expect(field("", 0).sets).toEqual([0]);
    expect(field("", 7, "number", true).sets).toEqual([7]);
    expect(field("abc", 1, "text").sets).toEqual([1]);
    expect(field("1.0", "1").sets).toEqual(["1"]);
  });
});
