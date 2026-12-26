import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { html, render } from "../../html";
import { html as hydrateHtml, render as hydrateRender } from "../../html/hydrate";
import { reconcileList } from "../../list";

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

describe("an empty template shows nothing", () => {
  it.each([
    ["html", html, render],
    ["hydrate", hydrateHtml as unknown as typeof html, hydrateRender as unknown as typeof render],
  ])("with %s", (_, html, render) => {
    const root = document.createElement("div");
    const show = (value: unknown) => {
      render(root, html`<p>${value}!</p>`);
      return root.textContent;
    };
    expect(show(html`<b>1</b>`)).toBe("1!");
    expect(show(html``)).toBe("!");
    expect(show(html`<b>2</b>`)).toBe("2!"); // this threw in 5.0.0
    expect(show([html``, html`<b>3</b>`, html``])).toBe("3!");
    expect(show([html`<b>4</b>`, html``])).toBe("4!");
    expect(show(html`<!-- a comment -->`)).toBe("!");
    expect(show("5")).toBe("5!");
  });
});
