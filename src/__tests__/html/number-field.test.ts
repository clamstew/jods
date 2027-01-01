import { describe, expect, it } from "vitest";
import { store } from "../../core";
import { JodsElement } from "../../element";
import { html, render } from "../../html";

const tick = () => new Promise<void>((r) => queueMicrotask(r));

describe("a number in a field", () => {
  const mount = (type: string, start: any, on: "input" | "change" = "input") => {
    const root = document.body.appendChild(document.createElement("div"));
    const s = { n: start };
    const view = () =>
      render(
        root,
        on === "change"
          ? html`<input type=${type} .value=${s.n} @change=${(e) => {
              s.n = +e.target.value;
              view();
            }} />`
          : html`<input type=${type} .value=${s.n} @input=${(e) => {
              s.n = +e.target.value;
              view();
            }} />`,
      );
    view();
    const el = root.querySelector("input")!;
    return { root, s, view, el };
  };
  const mockValue = (el: HTMLInputElement, now: string) => {
    const sets: any[] = [];
    let text = now;
    Object.defineProperty(el, "value", {
      configurable: true,
      get: () => text,
      set: (x) => (sets.push(x), (text = String(x))),
    });
    return { sets, text: () => text };
  };

  it("keeps a minus typed with +e.target.value over 5", () => {
    const { root, s, el } = mount("number", 5);
    el.focus();
    const field = mockValue(el, ""); // "-" : jsdom stores ""
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(s.n).toBe(0);
    expect(field.sets).toEqual([]);
    expect(field.text()).toBe("");
    root.remove();
  });
  it("keeps a minus typed through change as well as input", () => {
    const { root, s, el } = mount("number", 5, "change");
    el.focus();
    const field = mockValue(el, "");
    el.dispatchEvent(new Event("change", { bubbles: true }));
    expect(s.n).toBe(0);
    expect(field.sets).toEqual([]);
    root.remove();
  });

  it("takes an outside write of 0 while focused, from previous 0 and from previous 5", () => {
    for (const start of [0, 5]) {
      const { root, s, view, el } = mount("number", start);
      el.focus();
      const field = mockValue(el, "");
      el.dispatchEvent(new Event("input", { bubbles: true }));
      expect(field.sets).toEqual([]);
      s.n = 0;
      view();
      expect(field.sets).toEqual([0]);
      root.remove();
    }
    for (const start of [0, 5]) {
      const { root, s, view, el } = mount("number", start);
      el.focus();
      const field = mockValue(el, "");
      s.n = 0;
      view();
      expect(field.sets).toEqual([0]);
      root.remove();
    }
  });

  it("takes an outside write of 0 over 1e after valueAsNumber stored NaN", () => {
    const root = document.body.appendChild(document.createElement("div"));
    const s = { n: 5 as number };
    const view = () =>
      render(root, html`<input type="number" .value=${s.n} @input=${(e) => {
        s.n = e.target.valueAsNumber;
        view();
      }} />`);
    view();
    const el = root.querySelector("input")!;
    el.focus();
    const field = mockValue(el, "");
    Object.defineProperty(el, "valueAsNumber", { configurable: true, get: () => NaN });
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(Number.isNaN(s.n)).toBe(true);
    expect(field.sets).toEqual([]);
    s.n = 0;
    view();
    expect(field.sets).toEqual([0]);
    root.remove();
  });

  it("keeps 1. in a text field bound to a number during its own input", () => {
    const { root, s, el } = mount("text", 1);
    el.focus();
    el.value = "1.";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(s.n).toBe(1);
    expect(el.value).toBe("1.");
    root.remove();
  });

  it("takes an outside write in a focused text or search field", () => {
    for (const type of ["text", "search"]) {
      const { root, s, view, el } = mount(type, 1);
      el.focus();
      el.value = "1.";
      el.dispatchEvent(new Event("input", { bubbles: true }));
      expect(el.value).toBe("1.");
      s.n = 2;
      view();
      expect(el.value).toBe("2");
      root.remove();
    }
  });

  it("treats a range input like a number input", () => {
    const { root, s, view, el } = mount("range", 5);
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

  it("keeps typed text when the render waits for a microtask", async () => {
    const root = document.body.appendChild(document.createElement("div"));
    const s = { n: 5 };
    const view = () =>
      render(root, html`<input type="number" .value=${s.n} @input=${(e) => {
        s.n = +e.target.value;
        queueMicrotask(view);
      }} />`);
    view();
    const el = root.querySelector("input")!;
    el.focus();
    const field = mockValue(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(s.n).toBe(0);
    expect(field.sets).toEqual([]);
    root.remove();
  });

  it("keeps typed text when a JodsElement paints on a microtask", async () => {
    const s = store({ n: 5 });
    class FieldEl extends JodsElement {
      render() {
        return html`<input type="number" .value=${s.n} @input=${(e: Event) => {
          s.n = +(e.target as HTMLInputElement).value;
        }} />`;
      }
    }
    FieldEl.define("origin-number-field");
    const host = document.body.appendChild(new FieldEl());
    const el = host.querySelector("input")!;
    el.focus();
    const field = mockValue(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
    expect(s.n).toBe(0);
    expect(field.sets).toEqual([]);
    s.n = 7;
    await tick();
    expect(field.sets).toEqual([7]);
    host.remove();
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
    const { root, s, view, el } = mount("number", 5);
    el.focus();
    const field = mockValue(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
    expect(field.sets).toEqual([]);
    el.blur();
    expect(field.sets).toEqual([]); // blur itself writes nothing
    view();
    expect(s.n).toBe(0);
    expect(field.sets).toEqual([0]);
    root.remove();
  });

  it("shows a 0 at the first render, also where the template has a line break", () => {
    const root = document.createElement("div");
    render(root, html`<output .value=${0}>
    </output>`);
    expect(root.querySelector("output")!.value).toBe("0");
  });
});
