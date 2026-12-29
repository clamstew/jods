import { afterEach, describe, expect, it, vi } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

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
    flush();
    expect(
      goesOn(root.querySelector("form")!, root.querySelector("button")),
    ).toBe(false);
    expect(seen).toEqual([true]);
  });

  it("also when fields are named like what jods looks at", () => {
    const fn = vi.fn();
    const root = mount(
      html`<form @submit=${fn}><input name="action" /><input name="method" /><input name="matches" /></form>`
    );
    flush();
    expect(goesOn(root.querySelector("form")!)).toBe(false);
    expect(fn).toHaveBeenCalledOnce();
  });

  it("leaves forms alone that say where or how to send", () => {
    const fn = vi.fn();
    const results = [
      html`<form action="/else" @submit=${fn}></form>`,
      html`<form action="" @submit=${fn}></form>`,
      html`<form method="post" @submit=${fn}></form>`,
      html`<form method="get" @submit=${fn}></form>`,
      html`<form method="dialog" @submit=${fn}></form>`,
    ];
    for (const result of results) {
      expect(goesOn(mount(result).querySelector("form")!)).toBe(true);
    }
    flush();
    expect(fn).toHaveBeenCalledTimes(results.length);
  });

  it("leaves buttons alone that say where or how to send", () => {
    const root = mount(
      html`<form @submit=${() => {}}><button formaction="/else">A</button><button formmethod="post">B</button></form>`
    );
    for (const button of Array.from(root.querySelectorAll("button"))) {
      expect(goesOn(root.querySelector("form")!, button)).toBe(true);
    }
  });

  it("leaves a form alone when only a parent has @submit", () => {
    const fn = vi.fn();
    const root = mount(html`<div @submit=${fn}><form></form></div>`);
    flush();
    expect(goesOn(root.querySelector("form")!)).toBe(true);
    expect(fn).toHaveBeenCalledOnce();
  });

  it("leaves a custom event named submit alone", () => {
    const root = mount(html`<my-editor @submit=${() => {}}></my-editor>`);
    const event = new CustomEvent("submit", { cancelable: true });
    flush();
    expect(root.querySelector("my-editor")!.dispatchEvent(event)).toBe(true);
  });

  it("does nothing for other events, or without @submit", () => {
    const root = mount(html`<form @reset=${() => {}}></form>`);
    const form = root.querySelector("form")!;
    flush();
    expect(form.dispatchEvent(new Event("reset", { cancelable: true }))).toBe(
      true,
    );
    expect(goesOn(form)).toBe(true);
  });
});
