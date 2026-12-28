import { describe, it, expect, beforeEach } from "vitest";
import { html, render } from "../../html";
import { store } from "../../index";
import { JodsElement } from "../../element";

describe("jods/html plain-object class and style bindings (dream prototype)", () => {
  let root: HTMLDivElement;

  beforeEach(() => {
    root = document.createElement("div");
    document.body.innerHTML = "";
    document.body.appendChild(root);
  });

  it("renders class from a plain object and updates reactively", () => {
    const view = (on: boolean, muted: boolean) =>
      html`<button class=${{ btn: true, active: on, muted }}></button>`;
    render(root, view(true, false));
    const btn = root.firstElementChild as HTMLButtonElement;
    expect(btn.getAttribute("class")).toBe("btn active");

    render(root, view(false, true));
    expect(btn.getAttribute("class")).toBe("btn muted");
  });

  it("removes class attribute when all object keys are falsy", () => {
    render(root, html`<div class=${{ active: false, hidden: 0 }}></div>`);
    const div = root.firstElementChild as HTMLDivElement;
    expect(div.hasAttribute("class")).toBe(false);
  });

  it("renders class from an array with falsy values and nested objects", () => {
    const on = true;
    const off = false;
    render(
      root,
      html`<div class=${["card", on && "active", off && "hidden", null, undefined, 0, { big: true, small: false }]}></div>`
    );
    const div = root.firstElementChild as HTMLDivElement;
    expect(div.getAttribute("class")).toBe("card active big");
  });

  it("switches class cleanly between object, array, string, and null", () => {
    const view = (c: any) => html`<div class=${c}></div>`;
    render(root, view({ a: true, b: true }));
    const div = root.firstElementChild as HTMLDivElement;
    expect(div.getAttribute("class")).toBe("a b");

    render(root, view("plain"));
    expect(div.getAttribute("class")).toBe("plain");

    render(root, view(["x", "y"]));
    expect(div.getAttribute("class")).toBe("x y");

    render(root, view(null));
    expect(div.hasAttribute("class")).toBe(false);
  });

  it("renders style from a plain object (camelCase, kebab-case, custom props, numbers)", () => {
    render(
      root,
      html`<div style=${{ color: "red", backgroundColor: "blue", "font-size": "14px", "--gap": "8px", opacity: 0.5 }}></div>`
    );
    const div = root.firstElementChild as HTMLDivElement;
    expect(div.style.color).toBe("red");
    expect(div.style.backgroundColor).toBe("blue");
    expect(div.style.fontSize).toBe("14px");
    expect(div.style.getPropertyValue("--gap")).toBe("8px");
    expect(div.style.opacity).toBe("0.5");
  });

  it("removes style keys that disappear or become null/false/empty on re-render", () => {
    const view = (s: Record<string, any>) => html`<div style=${s}></div>`;
    render(root, view({ color: "red", backgroundColor: "blue", "--gap": "8px" }));
    const div = root.firstElementChild as HTMLDivElement;
    expect(div.style.color).toBe("red");
    expect(div.style.backgroundColor).toBe("blue");
    expect(div.style.getPropertyValue("--gap")).toBe("8px");

    render(root, view({ color: "green", "--gap": null }));
    expect(div.style.color).toBe("green");
    expect(div.style.backgroundColor).toBe("");
    expect(div.style.getPropertyValue("--gap")).toBe("");
  });

  it("switches style cleanly between string, object, and null", () => {
    const view = (s: any) => html`<div style=${s}></div>`;
    render(root, view("color: red; padding: 4px"));
    const div = root.firstElementChild as HTMLDivElement;
    expect(div.style.color).toBe("red");
    expect(div.style.padding).toBe("4px");

    render(root, view({ color: "blue" }));
    expect(div.style.color).toBe("blue");
    expect(div.style.padding).toBe("");

    render(root, view(null));
    expect(div.hasAttribute("style")).toBe(false);
  });

  it("updates when a mutated jods store object is passed directly to class or style", async () => {
    const ui = store({
      classes: { card: true, active: false } as Record<string, boolean>,
      boxStyle: { color: "red", opacity: "0.5" } as Record<string, string>,
    });

    class DreamCard extends JodsElement {
      render() {
        return html`<div class=${ui.classes} style=${ui.boxStyle}></div>`;
      }
    }
    const tag = "dream-class-style-card";
    DreamCard.define(tag);
    const el = document.createElement(tag);
    root.appendChild(el);

    const div = el.firstElementChild as HTMLDivElement;
    expect(div.getAttribute("class")).toBe("card");
    expect(div.style.color).toBe("red");
    expect(div.style.opacity).toBe("0.5");

    ui.classes.active = true;
    delete ui.boxStyle.opacity;
    ui.boxStyle.color = "green";
    await Promise.resolve();
    await Promise.resolve();

    expect(div.getAttribute("class")).toBe("card active");
    expect(div.style.color).toBe("green");
    expect(div.style.opacity).toBe("");
  });
});
