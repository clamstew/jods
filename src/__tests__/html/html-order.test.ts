import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { html, render } from "../../html";
import { html as hydrateHtml, render as hydrateRender } from "../../html/hydrate";
import { reconcileList } from "../../list";
import { flush } from "../../index";

const row = (i: number) => html`<p key=${i}><button data-i=${i}>${i}</button></p>`;
const ways = {
  html: (root: HTMLElement, order: number[]) => render(root, html`${order.map(row)}`),
  hydrate: (root: HTMLElement, order: number[]) =>
    hydrateRender(root, hydrateHtml`${order.map((i) => hydrateHtml`<p key=${i}><button data-i=${i}>${i}</button></p>`)}`),
  list: (root: HTMLElement, order: number[]) =>
    reconcileList(root, order, (i) => i, (i, _, old) => {
      if (old) return old;
      const p = document.createElement("p");
      p.innerHTML = `<button data-i=${i}>${i}</button>`;
      return p;
    }),
};

describe.each(Object.entries(ways))("a new order with %s", (_, draw) => {
  let root: HTMLElement;
  let order: number[];
  /** Draws the new order. Gives how many nodes were moved, and checks that it is right. */
  const change = (next: number[]) => {
    const moves = vi.spyOn(root, "insertBefore");
    draw(root, (order = next));
    const count = moves.mock.calls.length;
    moves.mockRestore();
    expect(Array.from(root.querySelectorAll("button"), (b) => +b.dataset.i!)).toEqual(order);
    return count;
  };
  const button = (i: number) => root.querySelector<HTMLElement>(`[data-i="${i}"]`)!;
  const moved = (from: number, to: number, list = order) => {
    const next = list.filter((_, i) => i !== from);
    next.splice(to, 0, list[from]);
    return next;
  };

  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
    draw(root, (order = Array.from({ length: 100 }, (_, i) => i)));
  });
  afterEach(() => document.body.replaceChildren());

  it("moves only what has to move", () => {
    expect(change(moved(10, 60))).toBe(1);
    expect(change(moved(60, 10))).toBe(1);
    // Two rows next to each other that go away: this took 90 moves before.
    expect(change(moved(20, 90, moved(20, 95)))).toBe(2);
    expect(change([...order].reverse())).toBe(99);
    expect(change(order.slice(1))).toBe(0);
  });

  it("never moves what has the focus", () => {
    const focused = button(50);
    focused.focus();
    const lost = vi.fn();
    focused.addEventListener("blur", lost);
    expect(change(moved(50, 40))).toBe(10);
    expect(change(moved(40, 55))).toBe(15);
    change([50, ...order.filter((i) => i !== 50)]);
    change([...order].reverse());
    expect(document.activeElement).toBe(focused);
    expect(lost).not.toHaveBeenCalled();
  });

  it("is right for any order, with new rows and without old ones", () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let id = 100;
    for (let round = 0; round < 150; round++) {
      if (round % 3) button(order[random(order.length)]).focus();
      const focused = document.activeElement as HTMLElement;
      let next = [...order];
      for (let k = random(6); k >= 0; k--) next = moved(random(next.length), random(next.length), next);
      for (let k = random(4); k; k--) next.splice(random(next.length), 0, id++);
      for (let k = random(4); k; k--) next.splice(random(next.length), 1);
      change(next);
      if (focused.isConnected) expect(document.activeElement).toBe(focused);
    }
  });
});

const both: [string, typeof html, typeof render][] = [
  ["html", html, render],
  ["hydrate", hydrateHtml as unknown as typeof html, hydrateRender as unknown as typeof render],
];

describe("an empty template shows nothing", () => {
  it.each(both)("with %s", (_, html, render) => {
    const root = document.createElement("div");
    const show = (value: unknown) => {
      render(root, html`<p>${value}!</p>`);
      return root.textContent;
    };
    flush();
    expect(show(html`<b>1</b>`)).toBe("1!");
    expect(show(html``)).toBe("!");
    expect(show(html`<b>2</b>`)).toBe("2!"); // this threw in 5.0.0
    expect(show([html``, html`<b>3</b>`, html``])).toBe("3!");
    expect(show([html`<b>4</b>`, html``])).toBe("4!");
    expect(show(html`<!-- a comment -->`)).toBe("!");
    expect(show("5")).toBe("5!");
  });
});

describe.each(both)("components in rows, with %s", (name, html, render) => {
  let root: HTMLElement;
  let list: (rows: unknown) => void;
  const component = (tag: string, connect: (el: HTMLElement) => void) =>
    customElements.define(`${tag}-${name}`, class extends HTMLElement {
      connectedCallback() {
        connect(this);
      }
    });
  /** A template with a tag name of ours in it. */
  const row = (text: string, key: number) => {
    const strings = (rowsOf[text] ||= Object.assign(text.replace(/x-\w+/g, `$&-${name}`).split("KEY"), { raw: [] }) as any);
    return html(strings, ...Array(strings.length - 1).fill(key));
  };
  const rowsOf: Record<string, TemplateStringsArray> = {};

  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
    list = (rows) => render(root, html`<section>${rows}</section>`);
  });
  afterEach(() => document.body.replaceChildren());

  it("find the rest of their new row when they connect", () => {
    const seen: unknown[] = [];
    component("x-tab", (el) => seen.push(el.nextElementSibling?.localName));
    list(null);
    list(row("<x-tab></x-tab><b></b>", 1));
    list([row("<x-tab></x-tab><b></b>", 1), row("<x-tab></x-tab><i></i>", 2)]);
    expect(seen).toEqual(["b", "i"]);
  });

  it("can remove the row behind them when they connect", () => {
    component("x-takes", () => root.querySelector(".old")?.remove());
    list([row('<p class="old" key=KEY></p>', 1)]);
    list([row(" <x-takes></x-takes> ", 2), row('<p class="old" key=KEY></p>', 1)]);
    expect(root.querySelectorAll(`x-takes-${name}`).length).toBe(1);
  });

  it.each(["<p key=KEY>KEY</p><x-ENDS></x-ENDS>", "<x-ENDS key=KEY></x-ENDS><p>KEY</p>"])("can take themselves away: %s", (text) => {
    // The whole page stood still in 5.0.2: it looked for the end of a row that was gone.
    const tag = text.startsWith("<p") ? "x-last" : "x-first";
    component(tag, (el) => el.remove());
    const some = (k: number) => (k % 3 ? row("<p key=KEY>KEY</p>", k) : row(text.replace(/x-ENDS/g, tag), k));
    for (const order of [[1, 2, 3, 4, 5, 6], [6, 1, 2, 3, 4, 5], [6, 1, 3, 2, 5, 4], [3, 6], [9, 6, 3, 1], [1, 3, 6, 9]]) {
      list(order.map(some));
      expect(root.textContent).toBe(order.join(""));
    }
    list(null);
    expect(root.querySelector("section")!.children.length).toBe(0);
  });

  it.each(["<x-dialog></x-dialog>", " <x-dialog></x-dialog> ", "<p></p><x-dialog></x-dialog>"])("leave with their row, also when they moved to the <body>: %s", (text) => {
    if (!customElements.get(`x-dialog-${name}`))
      component("x-dialog", (el) => el.parentNode !== document.body && document.body.append(el));
    const open = () => document.querySelectorAll(`x-dialog-${name}`).length;
    for (let round = 0; round < 2; round++) {
      list(row(text, 1));
      flush();
      expect(open()).toBe(1);
      list("");
      flush();
      expect(open()).toBe(0);
      list([row("<p key=KEY></p>", 1), row(`<i key=KEY></i>${text}`, 2)]);
      list([row(`<i key=KEY></i>${text}`, 2), row("<p key=KEY></p>", 1)]);
      flush();
      expect(open()).toBe(1);
      list([row("<p key=KEY></p>", 1)]);
      flush();
      expect(open()).toBe(0);
    }
  });

  it("rows with spaces around them are right after other code moved one", () => {
    const text = "\n  <p key=KEY>KEY</p>\n";
    list([1, 2, 3, 4].map((k) => row(text, k)));
    const [first, , third] = Array.from(root.querySelectorAll("p"));
    third.after(first);
    list([2, 3, 1, 4].map((k) => row(text, k)));
    expect(root.textContent!.replace(/\s/g, "")).toBe("2314");
    third.before(first);
    list([4, 2, 1, 3, 5].map((k) => row(text, k)));
    expect(root.textContent!.replace(/\s/g, "")).toBe("42135");
  });

  it("an empty view adds nothing, and clears the page each time", () => {
    const clear = () => render(root, html``);
    clear();
    flush();
    expect(Array.from(root.childNodes).filter((n) => n.nodeType === 3)).toEqual([]); // a text would hide the fallback of a <slot>
    root.append("other");
    clear();
    flush();
    expect(root.textContent).toBe("");
  });

  it("a value in a <textarea> or <title> does not stop the rest", () => {
    const show = (x: string) => render(root, html`<textarea>${x}</textarea><title>${x}</title><p>${x}</p>`);
    show("a");
    show("b");
    flush();
    expect(root.querySelector("p")!.textContent).toBe("b");
  });
});
