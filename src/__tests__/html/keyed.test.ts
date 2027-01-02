import { beforeEach, describe, expect, it } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

type Row = { id: unknown; text: string };
const rows = (...ids: unknown[]): Row[] => ids.map((id) => ({ id, text: "t" + id }));
const list = (items: Row[]) =>
  html`<ul>${items.map((r) => html`<li key=${r.id} class="row"><input .title=${r.text} />${r.text}</li>`)}</ul>`;

describe("jods/html keyed children", () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement("div");
    document.body.replaceChildren(root);
  });
  const lis = () => Array.from(root.querySelectorAll("li"));
  const text = () => lis().map((n) => n.textContent);

  it("keeps DOM nodes with their key across reorder, insert, and delete", () => {
    render(root, list(rows(1, 2, 3, 4)));
    const [a, b, c, d] = lis();
    render(root, list(rows(4, 2, 5, 1)));
    const now = lis();
    flush();
    expect(now[0]).toBe(d);
    expect(now[1]).toBe(b);
    expect(now[3]).toBe(a);
    expect(c.isConnected).toBe(false);
    expect(text()).toEqual(["t4", "t2", "t5", "t1"]);
  });

  it("never renders key as an attribute, on an element inside of the template either", () => {
    render(root, html`<p key=${1}><b key=${"x"}>y</b></p>`);
    flush();
    expect(root.querySelector("p")!.hasAttribute("key")).toBe(false);
    expect(root.querySelector("b")!.hasAttribute("key")).toBe(false);
  });

  it("remounts a single child when its key changes", () => {
    const view = (id: number) => html`<div>${html`<input key=${id} />`}</div>`;
    render(root, view(1));
    const first = root.querySelector("input");
    render(root, view(1));
    flush();
    expect(root.querySelector("input")).toBe(first);
    render(root, view(2));
    flush();
    expect(root.querySelector("input")).not.toBe(first);
  });

  it("still reuses unkeyed and null-keyed rows by position", () => {
    render(root, list(rows(null, null)));
    const before = lis();
    render(root, list([{ id: null, text: "z" }, { id: undefined, text: "y" }]));
    flush();
    expect(lis()).toEqual(before);
    expect(text()).toEqual(["z", "y"]);
  });

  it("renders every row when keys collide", () => {
    render(root, list(rows(1, 1, 2)));
    render(root, list(rows(2, 1, 1)));
    flush();
    expect(text()).toEqual(["t2", "t1", "t1"]);
    render(root, list(rows(1)));
    flush();
    expect(text()).toEqual(["t1"]);
  });

  it("mixes keyed rows with text, nodes, and unkeyed templates", () => {
    const node = document.createElement("i");
    const view = (ids: number[], flip: boolean) =>
      html`<div>${[flip ? node : "txt", ids.map((id) => html`<li key=${id}>${id}</li>`), flip ? "txt" : node, html`<em>e</em>`]}</div>`;
    render(root, view([1, 2], false));
    const [a, b] = lis();
    render(root, view([2, 1], true));
    flush();
    expect(lis()).toEqual([b, a]);
    expect(root.textContent).toBe("21txte");
    expect(node.isConnected).toBe(true);
  });

  it("a key built from several holes is an ordinary attribute, not an identity", () => {
    const view = () =>
      html`<ul>${[1, 2, 3].map((id) => html`<li key="${"todo"}-${id}"><input /></li>`)}</ul>`;
    render(root, view());
    const before = lis();
    render(root, view());
    flush();
    expect(lis()).toEqual(before);
    lis().forEach((li, i) => expect(li).toBe(before[i]));
    flush();
    expect(before[1].getAttribute("key")).toBe("todo-2");
  });

  it("the first of several rows with one key keeps its own nodes", () => {
    render(root, list(rows(1, 7, 7, 7, 2)));
    const before = lis();
    render(root, list(rows(1, 7, 7, 7, 2)));
    const now = lis();
    for (const i of [0, 1, 4]) expect(now[i]).toBe(before[i]);
  });

  it("does not throw on a copy of a template result", () => {
    const row = (x: string) => html`<li>${x}</li>`;
    const view = (items: unknown[]) => html`<ul>${items}</ul>`;
    render(root, view([row("a"), row("b")]));
    render(root, view([{ ...(row("A") as object) }, row("B")]));
    flush();
    expect(lis().at(-1)!.textContent).toBe("B");
  });

  it("does not lose a node that moves from a slot into a new template", () => {
    const node = document.createElement("i");
    const view = (wrap: boolean) => html`<div>${wrap ? html`<p>${node}</p>` : node}</div>`;
    render(root, view(false));
    render(root, view(true));
    flush();
    expect(node.parentElement!.localName).toBe("p");
  });

  // Issue #316
  it("keeps the row of a NaN key", () => {
    render(root, list(rows(NaN, 1)));
    const [a, b] = lis();
    render(root, list(rows(1, NaN)));
    flush();
    expect(lis()).toEqual([b, a]);
    expect(lis()[1]).toBe(a);
  });

  it.each<[string, (id: string) => unknown]>([
    ["an attribute with <", (id) => html`<li title="a<b" key=${id}>${id}</li>`],
    ["a comment", (id) => html`<!-- row --><li key=${id}>${id}</li>`],
    ["text", (id) => html`- <li key=${id}>${id}</li>`],
    ["a hole", (id) => html`${"-"}<li key=${id}>${id}</li>`],
    ["nothing, in capitals", (id) => html`<li KEY=${id}>${id}</li>`],
  ])("finds the key of the first element after %s", (_, row) => {
    const view = (ids: string[]) => html`<ul>${ids.map(row)}</ul>`;
    render(root, view(["a", "b"]));
    const [a, b] = lis();
    render(root, view(["b", "a"]));
    flush();
    expect(text()).toEqual(["b", "a"]);
    expect(lis()[0]).toBe(b);
    expect(lis()[1]).toBe(a);
    expect(a.hasAttribute("key")).toBe(false);
  });

  it("does not lose a node that moves to a hole in front, or back", () => {
    const node = document.createElement("i");
    const apart = (a: unknown, b: unknown) => html`<p>${a}</p><div>${b}</div>`;
    const together = (a: unknown, b: unknown) => html`<p>${a}<b></b>${b}</p>`;
    const nested = (a: unknown, b: unknown) => html`<p>${html`${a}<b></b>`}${html`<b></b>${b}`}</p>`;
    for (const view of [apart, together, nested]) {
      for (const [a, b] of [[null, node], [node, null], [null, node], [node, "x"]]) {
        render(root, view(a, b));
        flush();
        expect(root.querySelectorAll("i")).toHaveLength(1);
        expect(root.textContent).toBe(b === "x" ? "x" : "");
      }
      render(root, view(null, null));
      flush();
      expect(node.isConnected).toBe(false);
    }
  });

  it("rows without a key keep the app's own nodes when an earlier row goes", () => {
    const nodes = ["a", "b", "c"].map((t) => Object.assign(document.createElement("i"), { textContent: t }));
    const view = (items: Node[]) => html`<ul>${items.map((n) => html`<li>${n}</li>`)}</ul>`;
    render(root, view(nodes));
    render(root, view(nodes.slice(1)));
    flush();
    expect(text()).toEqual(["b", "c"]);
    render(root, view(nodes));
    flush();
    expect(text()).toEqual(["a", "b", "c"]);
  });

  it("matches a full rebuild for random edits", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n;
    const seen = new Map<unknown, Element>();
    for (let step = 0; step < 300; step++) {
      const ids = Array.from({ length: 12 }, (_, i) => i).filter(() => rnd(3));
      ids.sort(() => rnd(3) - 1);
      render(root, list(rows(...ids)));
      flush();
      expect(text()).toEqual(ids.map((i) => "t" + i));
      const now = lis();
      ids.forEach((id, i) => {
        if (seen.has(id)) expect(now[i]).toBe(seen.get(id));
      });
      seen.clear();
      ids.forEach((id, i) => seen.set(id, now[i]));
    }
  });

  it("fast-clears a dedicated list parent to empty while keeping the anchor", () => {
    render(root, list(rows(1, 2, 3, 4)));
    const ul = root.querySelector("ul")!;
    expect(lis()).toHaveLength(4);
    const anchor = ul.lastChild!;
    expect(anchor.nodeType).toBe(3); // empty text anchor

    render(root, list([]));
    expect(lis()).toHaveLength(0);
    expect(ul.childNodes).toHaveLength(1);
    expect(ul.firstChild).toBe(anchor);

    // Re-populating after fast clear works cleanly
    render(root, list(rows(10, 20)));
    expect(text()).toEqual(["t10", "t20"]);
  });

  it("does not wipe sibling nodes when clearing a list inside a mixed-children parent", () => {
    const mixed = (items: Row[]) =>
      html`<ul><li class="before">head</li>${items.map(
        (r) => html`<li key=${r.id} class="row">${r.text}</li>`
      )}<li class="after">tail</li></ul>`;

    render(root, mixed(rows(1, 2, 3)));
    const beforeEl = root.querySelector(".before")!;
    const afterEl = root.querySelector(".after")!;
    expect(root.querySelectorAll(".row")).toHaveLength(3);

    render(root, mixed([]));
    expect(root.querySelectorAll(".row")).toHaveLength(0);
    expect(root.querySelector(".before")).toBe(beforeEl);
    expect(root.querySelector(".after")).toBe(afterEl);
    expect(beforeEl.isConnected).toBe(true);
    expect(afterEl.isConnected).toBe(true);

    // Also when sibling is only before (anchor is still lastChild)
    const beforeOnly = (items: Row[]) =>
      html`<ul><li class="before">head</li>${items.map(
        (r) => html`<li key=${r.id} class="row">${r.text}</li>`
      )}</ul>`;
    render(root, beforeOnly(rows(1, 2, 3)));
    const beforeOnlyEl = root.querySelector(".before")!;
    render(root, beforeOnly([]));
    expect(root.querySelectorAll(".row")).toHaveLength(0);
    expect(root.querySelector(".before")).toBe(beforeOnlyEl);
    expect(beforeOnlyEl.isConnected).toBe(true);
  });

  it("preserves keyed identity on in-order update, 2-node swap, adjacent swap, and full reverse", () => {
    render(root, list(rows(1, 2, 3, 4, 5)));
    const initial = lis();

    // In-order update with changed labels
    render(root, list([1, 2, 3, 4, 5].map((id) => ({ id, text: "u" + id }))));
    expect(lis()).toEqual(initial);
    expect(text()).toEqual(["u1", "u2", "u3", "u4", "u5"]);

    // Distant 2-node swap (indices 1 and 4 -> ids 2 and 5)
    render(root, list([1, 5, 3, 4, 2].map((id) => ({ id, text: "s" + id }))));
    expect(lis()).toEqual([initial[0], initial[4], initial[2], initial[3], initial[1]]);
    expect(text()).toEqual(["s1", "s5", "s3", "s4", "s2"]);

    // Adjacent 2-node swap (indices 1 and 2 -> ids 5 and 3)
    render(root, list([1, 3, 5, 4, 2].map((id) => ({ id, text: "a" + id }))));
    expect(lis()).toEqual([initial[0], initial[2], initial[4], initial[3], initial[1]]);
    expect(text()).toEqual(["a1", "a3", "a5", "a4", "a2"]);

    // Full reverse (hits repeated 4-pointer cross-swap)
    render(root, list([2, 4, 5, 3, 1].map((id) => ({ id, text: "r" + id }))));
    expect(lis()).toEqual([initial[1], initial[3], initial[4], initial[2], initial[0]]);
    expect(text()).toEqual(["r2", "r4", "r5", "r3", "r1"]);
  });

  it("rebuilds a cross-swapped row when update() cannot patch it", () => {
    const view = (xs: { k: string; v: unknown }[]) => html`<ul>${xs.map(x => html`<li key=${x.k}>${x.v}</li>`)}</ul>`;
    render(root, view([{ k: "A", v: [html`<b>a1</b>`] }, { k: "M", v: [html`<b>m</b>`] }, { k: "B", v: [html`<b>b1</b>`] }]));
    root.querySelector("ul")!.children[0].innerHTML = "<span>corrupted</span>";
    render(root, view([{ k: "B", v: [html`<b>b2</b>`] }, { k: "M", v: [html`<b>m</b>`] }, { k: "A", v: [html`<b>a2</b>`] }]));
    // Expected last li: <b>a2</b>. Actual: <span>corrupted</span>
    expect(root.querySelector("ul")!.children[2].innerHTML).toBe("<b>a2</b>");
  });

  it("does not throw when a cross-swap anchor row moved itself out of the parent", () => {
    const view = (xs: string[]) => html`<ul>${xs.map(x => html`<li key=${x}>${x}</li>`)}</ul>`;
    render(root, view(["A", "M", "B", "D"]));
    document.body.appendChild(root.firstElementChild!.children[3]);
    expect(() => render(root, view(["B", "M", "A", "D"]))).not.toThrow(); // throws NotFoundError
  });
});
