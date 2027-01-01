import { describe, expect, it } from "vitest";
import { html, render } from "../../html";

describe("a number in a field", () => {
  const mount = (
    attrs: { type?: string; inputmode?: string },
    start: any,
    write: (el: HTMLInputElement) => any = (el) => +el.value,
  ) => {
    const root = document.body.appendChild(document.createElement("div"));
    const s = { n: start };
    const view = () =>
      render(
        root,
        html`<input
          type=${attrs.type ?? "text"}
          inputmode=${attrs.inputmode}
          .value=${s.n}
          @input=${(e) => {
            s.n = write(e.target);
            view();
          }}
        />`,
      );
    view();
    const el = root.querySelector("input")!;
    return { root, s, view, el };
  };
  const mockNumberText = (el: HTMLInputElement, start = "") => {
    const sets: any[] = [];
    let text = start;
    Object.defineProperty(el, "value", {
      configurable: true,
      get: () => text,
      set: (x) => (sets.push(x), (text = String(x))),
    });
    Object.defineProperty(el, "validity", {
      configurable: true,
      get: () => ({ badInput: text === "" || text === "-" || !Number.isFinite(+text) }),
    });
    return {
      sets,
      text: () => text,
      type: (keys: string) => {
        const seen: string[] = [];
        for (const key of keys) {
          text += key;
          el.dispatchEvent(new Event("input", { bubbles: true }));
          seen.push(text);
        }
        return seen;
      },
    };
  };

  it("keeps -5 typed over a selected 5 with +e.target.value", () => {
    const { root, s, el } = mount({ type: "number" }, 5);
    el.focus();
    const field = mockNumberText(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true })); // "-" : jsdom and Chrome store ""
    expect(s.n).toBe(0);
    expect(field.sets).toEqual([]);
    expect(field.text()).toBe("");
    field.type("-5");
    expect(s.n).toBe(-5);
    expect(field.text()).toBe("-5");
    root.remove();
  });

  it("keeps 1.05 in text and inputmode=decimal fields", () => {
    for (const attrs of [{ type: "text" }, { type: "text", inputmode: "decimal" }]) {
      const { root, s, el } = mount(attrs, 5);
      el.focus();
      el.value = "";
      const seen: string[] = [];
      for (const key of ["1", ".", "0", "5"]) {
        el.value += key;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        seen.push(el.value);
      }
      expect(seen).toEqual(["1", "1.", "1.0", "1.05"]);
      expect(s.n).toBe(1.05);
      expect(el.value).toBe("1.05");
      root.remove();
    }
  });

  it("takes an outside write of 0 while - is showing, from previous 0 and from previous 5", () => {
    for (const start of [0, 5]) {
      const { root, s, view, el } = mount({ type: "number" }, start, (field) => field.valueAsNumber);
      el.focus();
      const field = mockNumberText(el, "");
      Object.defineProperty(el, "valueAsNumber", { configurable: true, get: () => NaN });
      el.dispatchEvent(new Event("input", { bubbles: true }));
      expect(Number.isNaN(s.n)).toBe(true);
      expect(field.sets).toEqual([]);
      s.n = 0;
      view();
      expect(field.sets).toEqual([0]);
      root.remove();
    }
  });

  it("keeps typed junk that stores NaN, and takes an outside NaN write", () => {
    const { root, s, view, el } = mount({ type: "number" }, 5, (field) => field.valueAsNumber);
    el.focus();
    const field = mockNumberText(el, "");
    Object.defineProperty(el, "valueAsNumber", { configurable: true, get: () => NaN });
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(Number.isNaN(s.n)).toBe(true);
    expect(field.sets).toEqual([]);
    s.n = 5;
    view();
    expect(field.sets).toEqual([5]);
    s.n = NaN;
    view();
    expect(Number.isNaN(field.sets.at(-1))).toBe(true);
    root.remove();
  });

  it("takes an outside write of a different value while focused", () => {
    const { root, s, view, el } = mount({ type: "text", inputmode: "decimal" }, 1);
    el.focus();
    el.value = "1.";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(el.value).toBe("1.");
    s.n = 2;
    view();
    expect(el.value).toBe("2");
    root.remove();
  });

  it("shows 100 when a clamp handler turns typed 150 into 100", () => {
    const { root, s, el } = mount({ type: "number" }, 5, (field) => Math.min(100, +field.value));
    el.focus();
    el.value = "150";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(s.n).toBe(100);
    expect(el.value).toBe("100");
    root.remove();
  });

  it("treats a range input like a number input", () => {
    const { root, s, view, el } = mount({ type: "range" }, 5);
    el.focus();
    el.value = "3";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(s.n).toBe(3);
    expect(el.value).toBe("3");
    s.n = 0;
    view();
    expect(el.value).toBe("0");
    root.remove();
  });

  it("keeps a minus on a number field while the bound value is still 0", () => {
    const { root, s, el } = mount({ type: "number" }, 5);
    el.focus();
    const field = mockNumberText(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(s.n).toBe(0);
    expect(field.sets).toEqual([]);
    expect(field.text()).toBe("");
    root.remove();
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

  it("shows the bound value on the next render after blur", () => {
    const { root, s, view, el } = mount({ type: "text" }, 1);
    el.focus();
    el.value = "1.";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(el.value).toBe("1.");
    el.blur();
    expect(el.value).toBe("1."); // blur itself writes nothing
    view();
    expect(s.n).toBe(1);
    expect(el.value).toBe("1");
    root.remove();
  });

  it("writes BigInt, true, and false while focused, as main does", () => {
    for (const [shown, next, expected] of [
      ["1", 10n, "10"],
      ["1", true, "true"],
      ["0", false, "false"],
    ] as const) {
      const root = document.body.appendChild(document.createElement("div"));
      let v: unknown = shown === "1" ? 1 : 0;
      const view = () => render(root, html`<input .value=${v} />`);
      view();
      const el = root.querySelector("input")!;
      el.focus();
      el.value = shown;
      v = next;
      expect(() => view()).not.toThrow();
      expect(el.value).toBe(expected);
      root.remove();
    }
  });

  it("shows a 0 at the first render, also where the template has a line break", () => {
    const root = document.createElement("div");
    render(root, html`<output .value=${0}>
    </output>`);
    expect(root.querySelector("output")!.value).toBe("0");
  });
});
