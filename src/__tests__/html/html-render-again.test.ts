import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

// A row's connectedCallback or disconnectedCallback can render the same list
// again while it is being changed. See issue #368.
let hook: ((el: HTMLElement) => void) | undefined;
customElements.define("x-render-again", class extends HTMLElement {
  connectedCallback() {
    hook?.(this);
  }
  disconnectedCallback() {
    hook?.(this);
  }
});

describe("a render that starts inside a render of the same container", () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
  });
  afterEach(() => {
    hook = undefined;
    delete (Element.prototype as any).moveBefore;
  });

  const draw = (ids: string[], to = root) =>
    render(
      to,
      html`<ul>${ids.map((id) => html`<li key=${id}><x-render-again></x-render-again>${id}</li>`)}</ul>`
    );

  for (const native of [true, false]) {
    it(`random lists, ${native ? "with" : "without"} moveBefore()`, () => {
      if (native) {
        // As in a browser: the node does not disconnect.
        (Element.prototype as any).moveBefore = function (this: Element, node: Element, at: Node | null) {
          const run = hook;
          hook = undefined;
          this.insertBefore(node, at);
          hook = run;
        };
      }
      let seed = 5;
      const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
      const some = () => [..."abcdefgh"].filter(() => rnd(2)).sort(() => rnd(3) - 1);
      let again = 0;
      for (let step = 0; step < 600; step++) {
        const ids = some();
        const other = rnd(2) ? ids : some();
        let last = ids;
        let skip = rnd(4);
        let left = 1 + rnd(2);
        hook = () => {
          if (skip-- > 0 || left-- <= 0) return;
          again++;
          draw((last = other));
        };
        draw(ids);
        hook = undefined;
        expect(root.textContent).toBe(last.join(""));
        expect(root.querySelectorAll("li")).toHaveLength(last.length);
      }
      expect(again).toBeGreaterThan(300);
    });
  }

  it("runs after the first one, and only the last call counts", () => {
    draw(["a"]);
    const seen: string[] = [];
    hook = () => {
      hook = undefined;
      draw(["x"]);
      draw(["a", "c"]);
      seen.push(root.textContent!);
    };
    draw(["a", "b"]);
    expect(seen).toEqual(["ab"]);
    expect(root.textContent).toBe("ac");
  });

  it("keeps a DOM node that a template which is not shown had taken", () => {
    const node = document.createElement("i");
    const first = () => render(root, html`<div>${node}</div>`);
    customElements.define("x-goes-back", class extends HTMLElement {
      set v(_: unknown) {
        first();
      }
    });
    first();
    render(root, html`<div>${node}</div><x-goes-back .v=${1}></x-goes-back>`);
    flush();
    expect(root.querySelector("x-goes-back")).toBeNull();
    expect(root.querySelector("div")!.contains(node)).toBe(true);
  });

  it("another container does not wait", () => {
    const other = document.createElement("div");
    let seen = "";
    hook = () => {
      hook = undefined;
      draw(["x"], other);
      seen = other.textContent!;
    };
    draw(["a"]);
    expect([seen, root.textContent]).toEqual(["x", "a"]);
  });

  it("still runs when the first one throws, and later renders work", () => {
    customElements.define("x-throws-once", class extends HTMLElement {
      set v(bad: boolean) {
        if (!bad) return;
        view(false);
        throw new Error("bad");
      }
    });
    const view = (bad: boolean) => render(root, html`<x-throws-once .v=${bad}></x-throws-once><p>${bad}ok</p>`);
    flush();
    expect(() => view(true)).toThrow("bad");
    expect(root.querySelector("p")!.textContent).toBe("ok");
    draw(["a"]);
    flush();
    expect(root.textContent).toBe("a");
  });

  it("a setter that always renders again fails with an error and does not hang", () => {
    customElements.define("x-never-done", class extends HTMLElement {
      set v(_: unknown) {
        view();
      }
    });
    const view = () => render(root, html`<x-never-done .v=${1}></x-never-done>`);
    flush();
    expect(view).toThrow(RangeError);
  });
});
