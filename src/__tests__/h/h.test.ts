/**
 * `jods/h` hyperscript helper tests.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { store } from "../../core";
import { JodsElement, define } from "../../element";
import { h } from "../../h";
import { flush } from "../../index";

let uid = 0;
function uniqueName(prefix: string) {
  return `${prefix}-${++uid}`;
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  document.body.innerHTML = "";
});

describe("jods/h", () => {
  it("creates HTML elements for known tags and custom strings", () => {
    const div = h("div");
    expect(div).toBeInstanceOf(HTMLDivElement);
    expect(div.tagName).toBe("DIV");

    const input = h("input");
    expect(input).toBeInstanceOf(HTMLInputElement);

    const custom = h("x-widget");
    expect(custom.tagName).toBe("X-WIDGET");
  });

  it("sets string and number attributes", () => {
    const el = h("div", { id: "box", tabindex: 3, title: 0 });
    expect(el.getAttribute("id")).toBe("box");
    expect(el.getAttribute("tabindex")).toBe("3");
    expect(el.getAttribute("title")).toBe("0");
  });

  it("boolean true sets empty attribute; false/null/undefined remove it", () => {
    const el = h("input", { disabled: true, hidden: false, title: null });
    expect(el.hasAttribute("disabled")).toBe(true);
    expect(el.getAttribute("disabled")).toBe("");
    expect(el.hasAttribute("hidden")).toBe(false);
    expect(el.hasAttribute("title")).toBe(false);

    const again = h("div", { id: undefined, "data-x": false });
    expect(again.hasAttribute("id")).toBe(false);
    expect(again.hasAttribute("data-x")).toBe(false);
  });

  it("writes aria-* true and false as text, and still removes nullish values", () => {
    const closed = h("button", {
      "aria-expanded": false,
      "aria-pressed": true,
      disabled: true,
      hidden: false,
      checked: true,
    });
    expect(closed.getAttribute("aria-expanded")).toBe("false");
    expect(closed.getAttribute("aria-pressed")).toBe("true");
    expect(closed.getAttribute("disabled")).toBe("");
    expect(closed.hasAttribute("hidden")).toBe(false);
    expect(closed.getAttribute("checked")).toBe("");

    const mixed = h("div", {
      "aria-checked": "mixed",
      "aria-invalid": "true",
      "aria-hidden": null,
      "aria-busy": undefined,
    });
    expect(mixed.getAttribute("aria-checked")).toBe("mixed");
    expect(mixed.getAttribute("aria-invalid")).toBe("true");
    expect(mixed.hasAttribute("aria-hidden")).toBe(false);
    expect(mixed.hasAttribute("aria-busy")).toBe(false);
  });

  it("applies .prop after children so <select .value> sees options", () => {
    const sel = h(
      "select",
      { ".value": "b" },
      h("option", { value: "a" }, "A"),
      h("option", { value: "b" }, "B")
    );
    expect(sel.value).toBe("b");
    expect(sel.selectedIndex).toBe(1);
  });

  it("sets other DOM properties via .prop", () => {
    const input = h("input", { ".value": "hello", ".disabled": true });
    expect(input.value).toBe("hello");
    expect(input.disabled).toBe(true);
  });

  it("wires on* function props as event listeners", () => {
    const click = vi.fn();
    const btn = h("button", { onclick: click }, "Go");
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("does not treat non-function on* values as listeners", () => {
    const el = h("div", { onclick: "nope" });
    expect(el.getAttribute("onclick")).toBe("nope");
  });

  it("skips null, undefined, false, and true children", () => {
    const el = h(
      "div",
      null,
      "a",
      null,
      undefined,
      false,
      true,
      "b",
      false && h("span", null, "nope")
    );
    expect(el.textContent).toBe("ab");
    expect(el.querySelector("span")).toBeNull();
  });

  it("flattens nested arrays at any depth", () => {
    const el = h("ul", null, [
      h("li", null, "one"),
      [h("li", null, "two"), [h("li", null, "three")]],
    ]);
    expect(Array.from(el.querySelectorAll("li")).map((li) => li.textContent)).toEqual([
      "one",
      "two",
      "three",
    ]);
  });

  it("appends Node children directly and stringifies primitives", () => {
    const child = document.createElement("span");
    child.textContent = "node";
    const el = h("div", null, child, 42, "x");
    expect(el.firstChild).toBe(child);
    expect(el.textContent).toBe("node42x");
  });

  it("ignores inherited enumerable props", () => {
    const proto = { id: "from-proto" };
    const props = Object.create(proto) as Record<string, unknown>;
    props.title = "own";
    const el = h("div", props);
    expect(el.hasAttribute("id")).toBe(false);
    expect(el.getAttribute("title")).toBe("own");
  });

  it("integrates with JodsElement build/render", async () => {
    const s = store({ count: 1 });
    class Counter extends JodsElement {
      store = s;
      declare b: HTMLElement;
      build(root: ParentNode) {
        const btn = h(
          "button",
          { onclick: () => s.count++ },
          "+"
        );
        this.b = h("b");
        root.append(btn, this.b);
      }
      render() {
        this.b.textContent = String(s.count);
      }
    }
    define(uniqueName("h-counter"), Counter);
    const el = new Counter();
    document.body.appendChild(el);
    flush();
    expect(el.querySelector("b")!.textContent).toBe("1");
    el.querySelector("button")!.dispatchEvent(
      new MouseEvent("click", { bubbles: true })
    );
    await new Promise<void>((r) => setTimeout(r));
    expect(el.querySelector("b")!.textContent).toBe("2");
  });
});
