/**
 * Found when jods/html shared the runtime of jods/html/hydrate (5.0.4 only).
 */
import { describe, expect, it, vi } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

describe("unify html runtime regressions", () => {
  const box = () => document.body.appendChild(document.createElement("div"));

  it("resets a dirty checkbox when ?checked becomes false", () => {
    const root = box();
    const show = (on: boolean) => render(root, html`<input type="checkbox" ?checked=${on} />`);
    show(true);
    const input = root.querySelector("input")!;
    flush();
    expect(input.checked).toBe(true);
    input.checked = true;
    show(false);
    flush();
    expect(input.hasAttribute("checked")).toBe(false);
    expect(input.checked).toBe(false);
  });

  it("keeps a user-toggled checkbox until the store matches again", () => {
    const root = box();
    const show = (on: boolean) => render(root, html`<input type="checkbox" ?checked=${on} />`);
    show(true);
    const input = root.querySelector("input")!;
    input.checked = false;
    show(true);
    flush();
    expect(input.checked).toBe(false);
    show(false);
    flush();
    expect(input.checked).toBe(false);
    show(true);
    flush();
    expect(input.checked).toBe(true);
  });

  it("sets ?selected on an option and textarea defaultValue", () => {
    const root = box();
    render(
      root,
      html`<select><option ?selected=${true}>a</option></select>
        <textarea value=${"hi"}></textarea>`,
    );
    flush();
    expect(root.querySelector("option")!.selected).toBe(true);
    expect(root.querySelector("textarea")!.defaultValue).toBe("hi");
    expect(root.querySelector("textarea")!.value).toBe("hi");
  });

  it("keeps interpolated value=\"item-${x}\" on mount", () => {
    const root = box();
    render(root, html`<input value="item-${1}" />`);
    flush();
    expect(root.querySelector("input")!.value).toBe("item-1");
    render(root, html`<input value="item-${2}" />`);
    flush();
    expect(root.querySelector("input")!.value).toBe("item-2");
  });

  it("does not replaceWith a nested key= element on first mount", () => {
    const root = box();
    const spy = vi.spyOn(Element.prototype, "replaceWith");
    const view = (id: number, n: number) =>
      render(root, html`<main><section key=${id}><p>${n}</p></section></main>`);
    view(1, 1);
    const section = root.querySelector("section");
    view(1, 2);
    flush();
    expect(root.querySelector("section")).toBe(section);
    expect(spy).not.toHaveBeenCalled();
    view(2, 2);
    flush();
    expect(root.querySelector("section")).not.toBe(section);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it("updates a primitive text hole, including 0", () => {
    const root = box();
    const view = (v: unknown) => render(root, html`<p>${v}</p>`);
    view(0);
    flush();
    expect(root.querySelector("p")!.textContent).toBe("0");
    view("0");
    flush();
    expect(root.querySelector("p")!.textContent).toBe("0");
    view(false);
    flush();
    expect(root.querySelector("p")!.textContent).toBe("");
    view("hi");
    flush();
    expect(root.querySelector("p")!.textContent).toBe("hi");
  });
});
