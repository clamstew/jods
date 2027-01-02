/** Lists of texts, of nodes of the app, and of rows with an inner key. */
import { afterEach, describe, expect, it } from "vitest";
import { html, render } from "../../html";
import { flush } from "../../index";

const box = () => document.body.appendChild(document.createElement("div"));
afterEach(() => document.body.replaceChildren());

describe("what a hole shows", () => {
  it("texts in a list keep their text nodes, one for each", () => {
    const root = box();
    const view = (list: unknown) => render(root, html`<p>${list}</p>`);
    const p = () => root.querySelector("p")!;
    view(["a", 1, null, true, "", ["b"]]);
    flush();
    expect(p().textContent).toBe("a1b");
    const before = Array.from(p().childNodes);
    view(["x", 2, "y", ["z"]]);
    flush();
    expect(p().textContent).toBe("x2yz");
    expect(Array.from(p().childNodes).filter((n) => before.includes(n))).toHaveLength(before.length);
    view(["x", html`<b>${1}</b>`, "z"]);
    flush();
    expect(p().innerHTML).toBe("x<b>1</b>z");
    view("only");
    flush();
    expect(p().innerHTML).toBe("only");
    view([]);
    flush();
    expect(p().innerHTML).toBe("");
  });

  it("an array with gaps shows what is there", () => {
    const root = box();
    const list = Array(4);
    list[2] = html`<b>2</b>`;
    render(root, html`<p>${list}</p>`);
    flush();
    expect(root.innerHTML).toBe("<p><b>2</b></p>");
    render(root, html`<p>${Array(3)}</p>`);
    flush();
    expect(root.innerHTML).toBe("<p></p>");
  });

  it("a node of the app that moves in a list is not taken out first, so moveBefore() can keep its focus", () => {
    const root = box();
    const [a, b, c] = ["a", "b", "c"].map((name) => Object.assign(document.createElement("input"), { name }));
    const view = (list: Node[]) => render(root, html`<p>${list}</p>`);
    view([a, b, c]);
    const p: any = root.querySelector("p"), moved: Node[] = [];
    p.moveBefore = (node: Node, next: Node | null) => (moved.push(node), p.insertBefore(node, next));
    view([c, a, b]);
    flush();
    expect(Array.from(root.querySelectorAll("input"), (x) => x.name)).toEqual(["c", "a", "b"]);
    expect(moved).toContain(c);
  });

  it("only the node of the app that leaves a list, comes, or moves is touched", () => {
    const root = box();
    const [a, b, c, d] = ["a", "b", "c", "d"].map((name) => Object.assign(document.createElement("input"), { name }));
    const view = (list: Node[]) => render(root, html`<p>${list}</p>`);
    view([a, b, c]);
    const observer = new MutationObserver(() => {});
    observer.observe(root, { childList: true, subtree: true });
    const touched = (list: Node[]) => {
      view(list);
      flush();
      expect(Array.from(root.querySelectorAll("input"))).toEqual(list);
      return observer.takeRecords().flatMap((r) => [...Array.from(r.addedNodes), ...Array.from(r.removedNodes)]);
    };
    flush();
    expect(touched([b, c])).toEqual([a]);
    expect(touched([d, b, c])).toEqual([d]);
    expect(new Set(touched([b, c, d]))).toEqual(new Set([d]));
  });

  it("rows stay after the setter of one of them threw", () => {
    const root = box();
    let bad = false;
    class Row extends HTMLElement {
      set v(_: unknown) {
        if (bad) throw new Error("no");
      }
    }
    customElements.define("throw-row", Row);
    const view = (list: number[]) =>
      render(root, html`<ul>${list.map((n) => html`<li key=${n}>${n}<throw-row .v=${[n]}></throw-row></li>`)}</ul>`);
    view([1, 2, 3]);
    bad = true;
    flush();
    expect(() => view([2, 4])).toThrow("no");
    bad = false;
    view([1, 2, 3]);
    flush();
    expect(root.textContent).toBe("123");
    view([3, 5, 1]);
    flush();
    expect(root.textContent).toBe("351");
  });

  it("a <select> shows its .value again when the key of an option in it changes", () => {
    const root = box();
    const view = (key: number) =>
      render(root, html`<select .value=${"b"}><option>a</option><option key=${key} value="b">b${key}</option><option>c</option></select>`);
    view(1);
    flush();
    expect(root.querySelector("select")!.value).toBe("b");
    view(2);
    flush();
    expect(root.querySelector("select")!.value).toBe("b");
    expect(root.querySelector("option:nth-child(2)")!.textContent).toBe("b2");
  });
});

describe("a key further inside", () => {
  it("counts only when it is one whole value. On the first element a text around it is all right", () => {
    const root = box();
    const view = (n: number) => render(root, html`<p>${[html`<b key="a-${n}">${n}</b>`]}<i key="b-${n}">${n}</i><u key=${n}>${n}</u></p>`);
    view(1);
    const [b, i, u] = ["b", "i", "u"].map((x) => root.querySelector(x));
    flush();
    expect(root.innerHTML).toBe(`<p><b>1</b><i key="b-1">1</i><u>1</u></p>`);
    view(2);
    flush();
    expect(root.innerHTML).toBe(`<p><b>2</b><i key="b-2">2</i><u>2</u></p>`);
    expect([root.querySelector("b") === b, root.querySelector("i") === i, root.querySelector("u") === u]).toEqual([false, true, false]);
  });

  it("works in a list, in another one, and next to values on the same element", () => {
    const root = box();
    const view = (rows: number[], n: number) =>
      render(
        root,
        html`<ul>${rows.map((row) => html`<li key=${row} title=${n}>${row}<p key=${n} class="x${row}" title=${n}>${n}<b key=${row % 2 ? n : 0}>${row}</b></p></li>`)}</ul>`
      );
    view([1, 2, 3], 1);
    const [li, p] = [root.querySelectorAll("li"), root.querySelectorAll("p")];
    view([3, 1, 2], 1);
    flush();
    expect(Array.from(root.querySelectorAll("li"))).toEqual([li[2], li[0], li[1]]);
    expect(Array.from(root.querySelectorAll("p"))).toEqual([p[2], p[0], p[1]]);
    view([3, 1, 2], 2);
    flush();
    expect(Array.from(root.querySelectorAll("li"))).toEqual([li[2], li[0], li[1]]);
    expect(Array.from(root.querySelectorAll("p")).some((x) => Array.from(p).includes(x))).toBe(false);
    expect(root.querySelector("li")!.outerHTML).toBe(`<li title="2">3<p class="x3" title="2">2<b>3</b></p></li>`);
  });

  it("the new element comes where the old one was, also when other code took that one away", () => {
    const root = box();
    const view = (n: number) => render(root, html`<p><i>a</i><b key=${n}>${n}</b><i>c</i></p>`);
    view(1);
    root.querySelector("b")!.remove();
    view(1);
    flush();
    expect(root.textContent).toBe("ac");
    view(2);
    flush();
    expect(root.innerHTML).toBe("<p><i>a</i><b>2</b><i>c</i></p>");
  });
});
