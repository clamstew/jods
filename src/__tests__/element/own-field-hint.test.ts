/**
 * Dev hint when a JodsElement writes an own plain field that render() read
 * and nothing re-renders (issue #660, option B).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { JodsElement } from "../../element";
import { store, flush } from "../../index";
import { html } from "../../html";

const tick = () => new Promise<void>((done) => setTimeout(done, 0));
const later = () => new Promise<void>((done) => setTimeout(done, 20));

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

function hints(warn: { mock: { calls: unknown[][] } }) {
  return warn.mock.calls.map((c) => String(c[0])).filter((t) => t.includes("Own fields are not reactive"));
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("own class fields that render() reads", () => {
  it("warns once for the toggle case", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class OwnToggle extends JodsElement {
      open = false;
      render() {
        return html`<button @click=${() => (this.open = !this.open)}>${this.open ? "Hide" : "Show"}</button>`;
      }
    }
    const tag = uniqueName("own-toggle");
    OwnToggle.define(tag);
    const el = document.createElement(tag) as OwnToggle;
    document.body.append(el);
    el.querySelector("button")!.click();
    await later();
    const said = hints(warn);
    flush();
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("OwnToggle.open");
    expect(said[0]).toContain("state = store({ open: ... })");
    expect(said[0]).toContain("this.state.open");
    expect(said[0]).toContain("_open");
    expect(said[0]).toContain("#open");
    expect(said[0]).toContain(
      "Own fields are not reactive, and neither are in-place changes to an array or object. This warning only detects assignments to the field itself."
    );
    el.querySelector("button")!.click();
    await later();
    expect(hints(warn)).toHaveLength(1);
  });

  it("stays quiet for the store() pattern", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class StoreToggle extends JodsElement {
      state = store({ open: false });
      render() {
        return html`<button @click=${() => (this.state.open = !this.state.open)}>${this.state.open ? "Hide" : "Show"}</button>`;
      }
    }
    const tag = uniqueName("store-toggle");
    StoreToggle.define(tag);
    const el = document.createElement(tag) as StoreToggle;
    document.body.append(el);
    el.querySelector("button")!.click();
    await later();
    expect(el.querySelector("button")!.textContent).toBe("Hide");
    expect(hints(warn)).toEqual([]);
  });

  it("stays quiet for _underscore and #private fields", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class QuietBook extends JodsElement {
      _open = false;
      #secret = false;
      render() {
        const shown = this._open || this.#secret;
        return html`<button @click=${() => {
          this._open = !this._open;
          this.#secret = !this.#secret;
        }}>${shown}</button>`;
      }
    }
    const tag = uniqueName("quiet-book");
    QuietBook.define(tag);
    const el = document.createElement(tag) as QuietBook;
    document.body.append(el);
    el.querySelector("button")!.click();
    await later();
    expect(hints(warn)).toEqual([]);
  });

  it("stays quiet for render-counter writes inside render()", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const s = store({ n: 0 });
    class RenderCount extends JodsElement {
      renders = 0;
      store = s;
      render() {
        this.renders++;
        return html`<p>${s.n}:${this.renders}</p>`;
      }
    }
    const tag = uniqueName("render-count");
    RenderCount.define(tag);
    const el = document.createElement(tag) as RenderCount;
    document.body.append(el);
    s.n = 1;
    await later();
    expect(el.querySelector("p")!.textContent).toBe("1:2");
    expect(hints(warn)).toEqual([]);
  });

  it("stays quiet for function fields", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class FnField extends JodsElement {
      tap = () => {};
      render() {
        const tap = this.tap;
        return html`<button @click=${() => (this.tap = () => tap())}>x</button>`;
      }
    }
    const tag = uniqueName("fn-field");
    FnField.define(tag);
    const el = document.createElement(tag) as FnField;
    document.body.append(el);
    el.querySelector("button")!.click();
    await later();
    expect(hints(warn)).toEqual([]);
  });

  it("is absent in the production build", async () => {
    const distElement = resolve(__dirname, "../../../dist/element.js");
    if (!existsSync(distElement)) return;
    const code = readFileSync(distElement, "utf8");
    flush();
    expect(code).not.toMatch(/Own fields are not reactive/);
    expect(readFileSync(resolve(__dirname, "../../../dist/element.cjs"), "utf8")).not.toMatch(
      /Own fields are not reactive/
    );

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { JodsElement: BuiltElement } = await import(pathToFileURL(distElement).href);
    const { html: builtHtml } = await import(
      pathToFileURL(resolve(__dirname, "../../../dist/html.js")).href
    );
    class ProdToggle extends BuiltElement {
      open = false;
      render() {
        return builtHtml`<button @click=${() => (this.open = !this.open)}>${this.open ? "Hide" : "Show"}</button>`;
      }
    }
    const tag = uniqueName("prod-toggle");
    ProdToggle.define(tag);
    const el = document.createElement(tag) as HTMLElement & {
      open: boolean;
    };
    document.body.append(el);
    el.querySelector("button")!.click();
    await later();
    await tick();
    expect(hints(warn)).toEqual([]);
  });

  it("stays quiet when a write is followed by this.update()", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class UpdateToggle extends JodsElement {
      open = false;
      render() {
        return html`<p>${this.open ? "Hide" : "Show"}</p>`;
      }
    }
    const tag = uniqueName("update-toggle");
    UpdateToggle.define(tag);
    const el = document.createElement(tag) as UpdateToggle;
    document.body.append(el);
    el.open = true;
    el.update();
    await later();
    expect(el.querySelector("p")!.textContent).toBe("Hide");
    expect(hints(warn)).toEqual([]);
  });

  it("warns after an upgrade when the element was already in the DOM", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const tag = uniqueName("upgrade-toggle");
    const el = document.createElement(tag) as HTMLElement & { open: boolean };
    document.body.append(el);
    class UpgradeToggle extends JodsElement {
      open = false;
      render() {
        return html`<button @click=${() => (this.open = !this.open)}>${this.open ? "Hide" : "Show"}</button>`;
      }
    }
    UpgradeToggle.define(tag);
    await later();
    el.querySelector("button")!.click();
    await later();
    const said = hints(warn);
    flush();
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("UpgradeToggle.open");
  });

  it("stays quiet when a write keeps the same value", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class SameValue extends JodsElement {
      open = false;
      render() {
        return html`<p>${this.open ? "Hide" : "Show"}</p>`;
      }
    }
    const tag = uniqueName("same-value");
    SameValue.define(tag);
    const el = document.createElement(tag) as SameValue;
    document.body.append(el);
    el.open = false;
    await later();
    expect(hints(warn)).toEqual([]);
  });

  it("leaves a non-writable field alone", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class LockedField extends JodsElement {
      constructor() {
        super();
        Object.defineProperty(this, "locked", {
          value: 0,
          writable: false,
          enumerable: true,
          configurable: true,
        });
      }
      render() {
        return html`<p>${(this as any).locked}</p>`;
      }
    }
    const tag = uniqueName("locked-field");
    LockedField.define(tag);
    const el = document.createElement(tag) as LockedField;
    document.body.append(el);
    flush();
    expect(Object.getOwnPropertyDescriptor(el, "locked")!.writable).toBe(false);
    expect(() => {
      (el as any).locked = 1;
    }).toThrow(TypeError);
    await later();
    expect(hints(warn)).toEqual([]);
  });

  it("warns separately for two classes with the same name", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const make = () =>
      class Twin extends JodsElement {
        open = false;
        render() {
          return html`<button @click=${() => (this.open = !this.open)}>${this.open ? "Hide" : "Show"}</button>`;
        }
      };
    const First = make();
    const Second = make();
    const tagA = uniqueName("twin-a");
    const tagB = uniqueName("twin-b");
    First.define(tagA);
    Second.define(tagB);
    const a = document.createElement(tagA) as InstanceType<typeof First>;
    const b = document.createElement(tagB) as InstanceType<typeof Second>;
    document.body.append(a, b);
    a.querySelector("button")!.click();
    b.querySelector("button")!.click();
    await later();
    const said = hints(warn);
    flush();
    expect(said).toHaveLength(2);
    expect(said[0]).toContain("<" + tagA + ">");
    expect(said[1]).toContain("<" + tagB + ">");
  });

  it("warns when a second write follows update() before the first timer", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    class StepField extends JodsElement {
      n = 0;
      render() {
        return html`<p>${this.n}</p>`;
      }
    }
    const tag = uniqueName("step-field");
    StepField.define(tag);
    const el = document.createElement(tag) as StepField;
    document.body.append(el);
    el.n = 1;
    el.update();
    await Promise.resolve();
    expect(el.querySelector("p")!.textContent).toBe("1");
    el.n = 2;
    await later();
    expect(el.querySelector("p")!.textContent).toBe("1");
    const said = hints(warn);
    flush();
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("StepField.n");
  });
});
