import { describe, expect, it } from "vitest";
import { html, render } from "../../html";

// Found with a back office for a small shop: a price of 1.05 became 15
describe("a number in a field", () => {
  const draw = (root: HTMLElement, n: unknown) => render(root, html`<input .value=${n} />`);
  const field = (n: unknown) => {
    const root = document.createElement("div");
    draw(root, n);
    return { root, input: root.querySelector("input")! };
  };

  it("keeps what somebody types as long as it is that number", () => {
    const { root, input } = field(1);
    document.body.append(root);
    input.focus();
    for (const text of ["1.", "1.0", "01"]) {
      input.value = text;
      draw(root, 1); // somebody else changed something in this component
      expect(input.value).toBe(text);
    }
    draw(root, 1.5);
    expect(input.value).toBe("1.5");
    input.value = "-0";
    draw(root, -0);
    expect(input.value).toBe("-0");
    input.value = "-";
    draw(root, NaN);
    expect(input.value).toBe("-");
    draw(root, 7);
    expect(input.value).toBe("7");
    root.remove();
  });

  it("shows a 0 of other code while a '-' stands there, and keeps the '-' when the handler makes 0 of it", () => {
    const { root, input } = field(5);
    document.body.append(root);
    input.focus();
    Object.defineProperty(input, "validity", { configurable: true, value: { badInput: true } });
    input.value = ""; // what the browser says for "-"
    draw(root, 0); // +e.target.value
    expect(input.value).toBe("");
    draw(root, NaN); // e.target.valueAsNumber
    expect(input.value).toBe("");
    draw(root, 0); // Escape
    expect(input.value).toBe("0");
    root.remove();
  });

  it("shows the number when nobody is in the field: a button has set it to 0", () => {
    const { root, input } = field(1);
    document.body.append(root);
    for (const text of ["-", "5-3", " "]) {
      Object.defineProperty(input, "validity", { configurable: true, value: { badInput: true } });
      input.value = text;
      draw(root, 0);
      expect(input.value).toBe("0");
    }
    root.remove();
    render(root, html`<output .value=${0}>
    </output>`);
    expect(root.querySelector("output")!.value).toBe("0");
  });

  it("does not write NaN again, as that takes a '-' away in valueAsNumber", () => {
    const root = document.body.appendChild(document.createElement("div")), sets: number[] = [];
    const view = (n: number) => render(root, html`<input type="number" .valueAsNumber=${n} />`);
    view(1);
    root.querySelector("input")!.focus();
    let now = 1;
    Object.defineProperty(root.querySelector("input")!, "valueAsNumber", { get: () => now, set: (n) => sets.push((now = n)) });
    now = NaN; // somebody typed "-"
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

  it("an empty field is no 0", () => {
    const { root, input } = field(5);
    input.value = "";
    draw(root, 0);
    expect(input.value).toBe("0");
    draw(root, null);
    expect(input.value).toBe("");
  });
});

it("null in a <select> is the option without a value, as with value=", () => {
  const root = document.createElement("div"), names = ["Ann", "Bo"];
  const draw = (who: string | null) => render(root, html`<select .value=${who}><option value="">Nobody</option>${names.map((n) => html`<option value=${n}>${n}</option>`)}</select>`);
  draw(null);
  const select = root.querySelector("select")!;
  expect(select.selectedIndex).toBe(0);
  draw("Bo");
  expect(select.selectedIndex).toBe(2);
  draw(null);
  expect(select.selectedIndex).toBe(0);
});
