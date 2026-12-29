import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JodsElement } from "../../element";
import { html, render } from "../../html";
import { store, flush } from "../../index";

// Safari has no moveBefore(), and neither has jsdom: a node that is moved with
// insertBefore() loses the focus. See issue #357.
const row = (id: string) => html`<li key=${id}><p><input id=${id} value=${id + id + id} /></p></li>`;
const list = (ids: string[]) => html`<ul>${ids.map(row)}</ul>`;

describe("a keyed row keeps its focus without moveBefore()", () => {
  let root: HTMLElement;
  const blur = vi.fn();
  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
    blur.mockClear();
    root.addEventListener("focusout", blur);
  });
  afterEach(() => {
    delete (Element.prototype as any).moveBefore;
  });

  const order = (from: ParentNode = root) =>
    Array.from(from.querySelectorAll("input"), (n) => n.id).join("");
  const focus = (id: string, from: ParentNode = root) => {
    const input = from.querySelector<HTMLInputElement>("#" + id)!;
    input.focus();
    input.setSelectionRange(1, 2);
    return input;
  };

  it.each([
    ["bca", "first to last"],
    ["cab", "last to first"],
    ["cba", "reverse"],
    ["bac", "swap"],
    ["xabc", "insert before"],
    ["axbyc", "insert between"],
    ["cbxa", "reverse and insert"],
    ["b", "remove the others"],
    ["cxb", "remove, insert and move"],
  ])("abc to %s (%s), whichever row has it", (to) => {
    for (const id of "abc") {
      if (!to.includes(id)) continue;
      render(root, list([..."abc"]));
      const input = focus(id);
      blur.mockClear();
      render(root, list([...to]));
      flush();
      expect(order()).toBe(to);
      expect(document.activeElement).toBe(input);
      expect([input.selectionStart, input.selectionEnd]).toEqual([1, 2]);
      expect(blur).not.toHaveBeenCalled();
      render(root, html``);
    }
  });

  it("random orders, with rows of several nodes", () => {
    let seed = 11;
    const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    const view = (ids: string[]) =>
      html`<ul><i></i>${ids.map((id) => html`<b key=${id}>${id}</b>${[id]}<input id=${id} />`)}<i></i></ul>`;
    const all = [..."abcdefgh"];
    render(root, view(all));
    for (let step = 0; step < 300; step++) {
      const id = order()[rnd(order().length)];
      const input = root.querySelector<HTMLInputElement>("#" + id)!;
      input.focus();
      blur.mockClear();
      const ids = all.filter((x) => x == id || rnd(3)).sort(() => rnd(3) - 1);
      render(root, view(ids));
      flush();
      expect(root.textContent).toBe(ids.map((x) => x + x).join(""));
      expect(order()).toBe(ids.join(""));
      expect(root.querySelector("ul")!.children[0].localName).toBe("i");
      expect(document.activeElement).toBe(input);
      expect(blur).not.toHaveBeenCalled();
    }
  });

  it("a row that is itself in a moved row, and focus in a component's shadow root", async () => {
    const s = store({ ids: ["a", "b", "c"] });
    class Field extends JodsElement {
      static shadow = true;
      render() {
        return html`<ul>${s.ids.map(row)}</ul>`;
      }
    }
    Field.define("x-focus-field");
    const view = (ids: string[]) =>
      html`<ul>${ids.map((id) => html`<li key=${id}><x-focus-field id=${"f" + id}></x-focus-field></li>`)}</ul>`;
    render(root, view(["1", "2", "3"]));
    const host = root.querySelector("#f2")!;
    const input = focus("b", host.shadowRoot!);
    // the list inside the shadow root
    s.ids = ["c", "b", "a"];
    await Promise.resolve();
    expect(order(host.shadowRoot!)).toBe("cba");
    expect(host.shadowRoot!.activeElement).toBe(input);
    // the list around the component
    render(root, view(["3", "2", "1"]));
    flush();
    expect(document.activeElement).toBe(host);
    expect(host.shadowRoot!.activeElement).toBe(input);
    expect(input.selectionStart).toBe(1);
  });

  it("does not hang when the focused node comes from another hole", () => {
    const input = document.createElement("input");
    const view = (a: unknown, b: unknown) => html`<div>${a}<hr />${b}</div>`;
    render(root, view(["1", "2"], input));
    input.focus();
    render(root, view(["1", input, "2"], "3"));
    flush();
    expect(root.textContent).toBe("123");
  });

  it.each(["connectedCallback", "disconnectedCallback"])(
    "does not hang when a moved row renders the list again in its %s",
    (callback) => {
      let again: (() => void) | undefined;
      const tag = "x-again-" + callback.toLowerCase();
      customElements.define(
        tag,
        class extends HTMLElement {
          connectedCallback() {
            if (callback == "connectedCallback") this.act();
          }
          disconnectedCallback() {
            if (callback == "disconnectedCallback") this.act();
          }
          act() {
            const run = again;
            again = undefined;
            run?.();
          }
        }
      );
      const draw = (ids: string) => {
        const rows = [...ids].map((id) => {
          const li = html`<li key=${id}><i></i><input id=${id} /></li>`;
          return li;
        });
        render(root, html`<ul>${rows}</ul>`);
        root.querySelectorAll("li > i:empty").forEach((i) => i.append(document.createElement(tag)));
      };
      draw("abcd");
      const input = focus("d");
      again = () => draw("dabc");
      draw("dabc");
      flush();
      expect(again).toBeUndefined();
      expect(order()).toBe("dabc");
      expect(document.activeElement).toBe(input);
    }
  );

  it("uses moveBefore() for every move where the browser has it", () => {
    const moved: string[] = [];
    (Element.prototype as any).moveBefore = function (this: Element, node: Element, at: Node | null) {
      moved.push(node.querySelector("input")!.id);
      this.insertBefore(node, at);
    };
    render(root, list([..."abc"]));
    focus("b");
    render(root, list([..."bca"]));
    // Only "a" goes: moving "b" and "c" would do the same with more work.
    flush();
    expect(moved).toEqual(["a"]);
    expect(order()).toBe("bca");
  });
});
