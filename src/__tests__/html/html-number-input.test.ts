import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { html, render } from "../../html";

// Real number fields give "" as their value for text that is no number yet, such
// as "-" or "1e". jsdom has no `badInput`, so this field does what Chrome does.
describe("typing a number into a field with `.value=${number}`", () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
  });
  afterEach(() => document.body.replaceChildren());

  const reads = {
    valueAsNumber: (text: string) => (text ? Number(text) : NaN),
    "+value": (text: string) => +text,
    "null when empty": (text: string) => (text ? Number(text) : null),
  };

  const field = (read: (text: string) => unknown, first: unknown = 30) => {
    let state = first;
    root.replaceChildren();
    const draw = () => render(root, html`<input type="number" .value=${state} />`);
    draw();
    const el = root.querySelector("input")!;
    let shown = String(first);
    const bad = () => shown !== "" && Number.isNaN(Number(shown));
    Object.defineProperty(el, "value", {
      configurable: true,
      get: () => (bad() ? "" : shown),
      set: (v: unknown) => {
        shown = v === null || Number.isNaN(Number(v)) ? "" : String(v);
      },
    });
    Object.defineProperty(el, "validity", { get: () => ({ badInput: bad() }) });
    return {
      /** Each text is what the field shows after one more key. */
      type(...texts: string[]) {
        for (const text of texts) {
          shown = text;
          state = read(el.value);
          draw();
          draw(); // something else on the page changed
        }
        return this;
      },
      set(value: unknown) {
        state = value;
        draw();
        return this;
      },
      shown: () => shown,
      state: () => state,
    };
  };

  for (const [name, read] of Object.entries(reads)) {
    it.each([
      [["-", "-0", "-0.", "-0.5"], -0.5],
      [["1", "1.", "1.5", "1.50"], 1.5],
      [["1", "1.", "1.0", "1.05"], 1.05],
      [["1", "1e", "1e5"], 1e5],
      [[".", ".5"], 0.5],
      [["12.5", "12."], 12],
      [["100", "-100"], -100],
    ])(`${name}: %j stays as typed`, (texts, number) => {
      const f = field(read).type(...texts);
      expect(f.shown()).toBe(texts.at(-1));
      expect(f.state()).toBe(number);
    });

    it(`${name}: a lone minus stays, also when the state was 0`, () => {
      expect(field(read).type("-").shown()).toBe("-");
      expect(field(read, 0).type("-").shown()).toBe("-");
    });

    it(`${name}: a change from outside shows`, () => {
      expect(field(read).type("-").set(7).shown()).toBe("7");
      expect(field(read).type("1.50").set(2).shown()).toBe("2");
      expect(field(read).type("12").set(0).shown()).toBe("0");
      expect(field(read).type("").set(0).shown()).toBe("0");
      expect(field(read).type("12").set(NaN).shown()).toBe("");
    });
  }

  it("a 0 from outside replaces a lone minus that was read as NaN or null", () => {
    expect(field(reads.valueAsNumber).type("-").set(0).shown()).toBe("0");
    expect(field(reads["null when empty"]).type("-").set(0).shown()).toBe("0");
  });

  it("typing behind the 0 that the app put into an empty field leaves no 0 in front", () => {
    const f = field(reads["+value"]).type("");
    expect(f.shown()).toBe("0");
    expect(f.type("05").shown()).toBe("5");
  });

  it("an app that limits the number shows its limit", () => {
    expect(field((text) => Math.min(99, +text)).type("123").shown()).toBe("99");
  });

  it("text in a text field with another string is still replaced", () => {
    const view = (v: string) => render(root, html`<input .value=${v} />`);
    view("1.50");
    view("1.5");
    expect(root.querySelector("input")!.value).toBe("1.5");
  });

  it.each([
    ["1", true, "true"],
    [" ", 0, "0"],
    ["1.0", "1", "1"],
    ["abc", NaN, "NaN"],
  ])("the text %j in a text field is replaced by %j", (typed, value, want) => {
    const view = (v: unknown) => render(root, html`<input .value=${v} />`);
    view("x");
    const el = root.querySelector("input")!;
    el.value = typed;
    view(value);
    expect(el.value).toBe(want);
  });

  it("`.valueAsNumber` with NaN is not set again on every draw", () => {
    const view = () => render(root, html`<input type="number" .valueAsNumber=${NaN} />`);
    view();
    let sets = 0;
    Object.defineProperty(root.querySelector("input")!, "valueAsNumber", {
      get: () => NaN,
      set: () => sets++,
    });
    view();
    expect(sets).toBe(0);
  });

  it("a component's own `value` property always gets the value itself", () => {
    class Box extends HTMLElement {
      value: unknown = "";
    }
    customElements.define("number-input-box", Box);
    const view = (v: unknown) =>
      render(root, html`<number-input-box .value=${v}></number-input-box>`);
    for (const v of [null, 0, "5", 5, NaN]) {
      view(v);
      expect((root.firstElementChild as Box).value).toBe(v);
    }
  });
});
