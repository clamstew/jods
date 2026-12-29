/**
 * `jods/html` `@event` parts: swap, removal, and what a handler sees.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

let root: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = "";
  root = document.createElement("div");
  document.body.appendChild(root);
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

const click = (el: Element) =>
  el.dispatchEvent(new MouseEvent("click", { bubbles: true }));

describe("jods/html @event", () => {
  it("calls only the latest inline handler after each render", () => {
    const calls: number[] = [];
    const view = (n: number) => html`<button @click=${() => calls.push(n)}>x</button>`;
    render(root, view(1));
    const btn = root.querySelector("button")!;
    click(btn);
    render(root, view(2));
    click(btn);
    render(root, view(3));
    render(root, view(4));
    click(btn);
    flush();
    expect(calls).toEqual([1, 2, 4]);
    expect(root.querySelector("button")).toBe(btn);
  });

  it("does not touch the element's listeners when only the function changes", () => {
    const add = vi.spyOn(EventTarget.prototype, "addEventListener");
    const remove = vi.spyOn(EventTarget.prototype, "removeEventListener");
    const view = (n: number) => html`<button @click=${() => n}>x</button>`;
    render(root, view(1));
    const btn = root.querySelector("button")!;
    const on = (spy: typeof add) =>
      (spy.mock.instances as unknown[]).filter((t) => t === btn).length;
    flush();
    expect(on(add)).toBe(1);
    for (let n = 2; n < 6; n++) render(root, view(n));
    flush();
    expect(on(add)).toBe(1);
    expect(on(remove)).toBe(0);
  });

  it("removes the listener on null, undefined, and false, and adds it back", () => {
    const add = vi.spyOn(EventTarget.prototype, "addEventListener");
    const remove = vi.spyOn(EventTarget.prototype, "removeEventListener");
    const fn = vi.fn();
    const view = (h: unknown) => html`<button @click=${h}>x</button>`;
    render(root, view(fn));
    const btn = root.querySelector("button")!;
    const on = (spy: typeof add) =>
      (spy.mock.instances as unknown[]).filter((t) => t === btn).length;

    for (const off of [null, undefined, false]) {
      render(root, view(off));
      click(btn);
      render(root, view(fn));
      click(btn);
    }
    flush();
    expect(fn).toHaveBeenCalledTimes(3);
    expect(on(add)).toBe(4);
    expect(on(remove)).toBe(3);

    // Going from one "off" value to another does nothing.
    render(root, view(null));
    render(root, view(false));
    render(root, view(undefined));
    flush();
    expect(on(remove)).toBe(4);
    click(btn);
    flush();
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("starts without a listener when the first value is not a function", () => {
    const add = vi.spyOn(EventTarget.prototype, "addEventListener");
    const fn = vi.fn();
    const view = (h: unknown) => html`<button @click=${h}>x</button>`;
    render(root, view(undefined));
    const btn = root.querySelector("button")!;
    flush();
    expect(add.mock.instances).not.toContain(btn);
    click(btn);
    render(root, view(fn));
    click(btn);
    flush();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("ignores values that are not functions without throwing on dispatch", () => {
    const view = (h: unknown) => html`<button @click=${h}>x</button>`;
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => errors.push(e.error);
    window.addEventListener("error", onError);
    for (const v of ["alert(1)", 1, {}, { handleEvent() {} }, true]) {
      render(root, view(v));
      click(root.querySelector("button")!);
    }
    window.removeEventListener("error", onError);
    flush();
    expect(errors).toEqual([]);
  });

  it("calls the handler with the element as this and the event as argument", () => {
    const seen: unknown[][] = [];
    function handler(this: unknown, ...args: unknown[]) {
      seen.push([this, ...args, (args[0] as Event).currentTarget]);
    }
    const row = (id: string) => html`<button id=${id} @click=${handler}>x</button>`;
    render(root, html`<div>${["a", "b"].map(row)}</div>`);
    const [a, b] = Array.from(root.querySelectorAll("button"));
    const ea = new MouseEvent("click", { bubbles: true });
    a.dispatchEvent(ea);
    click(b);
    flush();
    expect(seen[0]).toEqual([a, ea, a]);
    expect(seen[1][0]).toBe(b);
    expect(seen[1][2]).toBe(b);
    expect(seen[0]).toHaveLength(3);
  });

  it("binds several events on one element and the same event on many", () => {
    const log: string[] = [];
    const view = (tag: string) =>
      html`<input @focus=${() => log.push(tag + ":focus")} @input=${() =>
          log.push(tag + ":input")} /><button @click=${() => log.push(tag + ":click")}>
          x
        </button>`;
    render(root, view("a"));
    render(root, view("b"));
    const input = root.querySelector("input")!;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("focus"));
    click(root.querySelector("button")!);
    flush();
    expect(log).toEqual(["b:input", "b:focus", "b:click"]);
  });

  it("keeps handlers working after a handler throws", () => {
    const errors: unknown[] = [];
    const onError = (e: ErrorEvent) => {
      errors.push(e.error);
      e.preventDefault();
    };
    window.addEventListener("error", onError);
    const boom = new Error("boom");
    const ok = vi.fn();
    const view = (h: () => void) => html`<button @click=${h}>x</button>`;
    render(
      root,
      view(() => {
        throw boom;
      })
    );
    const btn = root.querySelector("button")!;
    click(btn);
    render(root, view(ok));
    click(btn);
    window.removeEventListener("error", onError);
    flush();
    expect(errors).toEqual([boom]);
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it("stops calling handlers of rows that were removed, and keeps the rest", () => {
    const log: string[] = [];
    const row = (id: string) => html`<button @click=${() => log.push(id)}>${id}</button>`;
    const view = (ids: string[]) => html`<div>${ids.map(row)}</div>`;
    render(root, view(["a", "b", "c"]));
    const [a, b, c] = Array.from(root.querySelectorAll("button"));
    render(root, view(["a", "c"]));
    // Positional: the second node now shows "c"; the third node left the DOM.
    flush();
    expect(Array.from(root.querySelectorAll("button"))).toEqual([a, b]);
    click(a);
    click(b);
    flush();
    expect(log).toEqual(["a", "c"]);
    expect(c.isConnected).toBe(false);
  });

  it("uses the handler from the latest render even mid-dispatch", () => {
    // A listener that runs earlier on the same element re-renders with a new
    // inline handler. The part's listener stays in place, so the new handler
    // gets this event instead of the event being dropped.
    const log: string[] = [];
    const view = (n: number) => html`<button @click=${() => log.push("h" + n)}>x</button>`;
    render(root, view(1));
    const btn = root.querySelector("button")!;
    btn.addEventListener("click", () => log.push("other"));
    btn.addEventListener(
      "click",
      () => {
        log.push("capture");
        render(root, view(2));
      },
      { capture: true }
    );
    click(btn);
    flush();
    expect(log).toEqual(["capture", "h2", "other"]);
  });

  it("keeps its place among other listeners when the handler changes", () => {
    const log: string[] = [];
    const view = (n: number) => html`<button @click=${() => log.push("h" + n)}>x</button>`;
    render(root, view(1));
    const btn = root.querySelector("button")!;
    btn.addEventListener("click", () => log.push("other"));
    render(root, view(2));
    click(btn);
    flush();
    expect(log).toEqual(["h2", "other"]);
  });
});
