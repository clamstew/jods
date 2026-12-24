import { afterEach, describe, expect, it, vi } from "vitest";
import { html, render } from "../../html";

/** Sends a cancelable submit event and tells whether the browser would go on. */
function goesOn(form: Element, submitter: Element | null = null): boolean {
  const event = new Event("submit", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "submitter", { value: submitter });
  return form.dispatchEvent(event);
}

function mount(result: ReturnType<typeof html>): HTMLElement {
  const root = document.createElement("div");
  document.body.append(root);
  render(root, result);
  return root;
}

afterEach(() => document.body.replaceChildren());

describe("@submit", () => {
  it("stops the reload of a form without an action, before the handler runs", () => {
    const seen: boolean[] = [];
    const root = mount(
      html`<form @submit=${(e: Event) => seen.push(e.defaultPrevented)}>
        <button>Go</button>
      </form>`,
    );
    expect(
      goesOn(root.querySelector("form")!, root.querySelector("button")),
    ).toBe(false);
    expect(seen).toEqual([true]);
  });

  it("also when @submit is on a parent of the form", () => {
    const root = mount(html`<div @submit=${() => {}}><form></form></div>`);
    expect(goesOn(root.querySelector("form")!)).toBe(false);
  });

  it("also when a field is named action or method", () => {
    const root = mount(
      html`<form @submit=${() => {}}>
        <input name="action" /><input name="method" value="dialog" />
      </form>`,
    );
    expect(goesOn(root.querySelector("form")!)).toBe(false);
  });

  it("leaves forms alone that go somewhere", () => {
    const fn = vi.fn();
    for (const result of [
      html`<form action="/else" @submit=${fn}></form>`,
      html`<form action="" @submit=${fn}></form>`,
      html`<form method="dialog" @submit=${fn}></form>`,
      html`<form method="DIALOG" @submit=${fn}></form>`,
    ]) {
      expect(goesOn(mount(result).querySelector("form")!)).toBe(true);
    }
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it("leaves buttons alone that go somewhere themselves", () => {
    const root = mount(
      html`<form @submit=${() => {}}>
        <button formaction="/else">A</button
        ><button formmethod="dialog">B</button>
      </form>`,
    );
    for (const button of Array.from(root.querySelectorAll("button"))) {
      expect(goesOn(root.querySelector("form")!, button)).toBe(true);
    }
  });

  it("leaves a custom event named submit alone", () => {
    const root = mount(html`<my-editor @submit=${() => {}}></my-editor>`);
    expect(goesOn(root.querySelector("my-editor")!)).toBe(true);
  });

  it("does nothing for other events, or without @submit", () => {
    const root = mount(html`<form @reset=${() => {}}></form>`);
    const form = root.querySelector("form")!;
    expect(form.dispatchEvent(new Event("reset", { cancelable: true }))).toBe(
      true,
    );
    expect(goesOn(form)).toBe(true);
  });
});
