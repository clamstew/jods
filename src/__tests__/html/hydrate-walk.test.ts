/**
 * SSR-walk adapter: adopt server HTML, strip markers, then update with the
 * 5.0 single-text-node runtime.
 */
import { describe, expect, it } from "vitest";
import { html, render } from "../../html/hydrate";

const adopt = (root: ParentNode, result: ReturnType<typeof html>) =>
  (result as typeof result & { [key: symbol]: (root: ParentNode, hyd?: number) => boolean })[
    Symbol.for("jods.render")
  ](root, 1);

const comments = (root: ParentNode) => {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const out: string[] = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push((n as Comment).data);
  return out;
};

describe("jods/html/hydrate SSR-walk adapter", () => {
  it("adopts a primitive hole and keeps the same element on update", () => {
    const root = document.createElement("div");
    root.innerHTML = `<b class="live">0</b>`;
    const node = root.querySelector("b")!;
    const view = (n: number) => html`<b class="live">${n}</b>`;
    expect(adopt(root, view(0))).toBe(true);
    expect(root.querySelector("b")).toBe(node);
    render(root, view(1));
    expect(root.querySelector("b")).toBe(node);
    expect(node.textContent).toBe("1");
    expect(comments(root)).toEqual([]);
  });

  it("adopts empty and conditional holes, then fills them", () => {
    const root = document.createElement("div");
    root.innerHTML = `<p></p><div></div>`;
    const p = root.querySelector("p")!;
    const box = root.querySelector("div")!;
    const view = (name: string | null, on: boolean) =>
      html`<p>${name}</p><div>${on && html`<b>on</b>`}</div>`;
    expect(adopt(root, view(null, false))).toBe(true);
    expect(root.querySelector("p")).toBe(p);
    expect(p.textContent).toBe("");
    render(root, view("Ada", true));
    expect(root.querySelector("p")).toBe(p);
    expect(p.textContent).toBe("Ada");
    expect(root.querySelector("div")).toBe(box);
    expect(box.textContent).toBe("on");
    render(root, view(null, false));
    expect(p.textContent).toBe("");
    expect(box.textContent).toBe("");
    expect(comments(root)).toEqual([]);
  });

  it("splits static text that HTML parsing merged with a hole", () => {
    const root = document.createElement("div");
    root.innerHTML = `<p>Hello Ada!</p>`;
    const p = root.querySelector("p")!;
    const view = (name: string) => html`<p>Hello ${name}!</p>`;
    expect(adopt(root, view("Ada"))).toBe(true);
    expect(root.querySelector("p")).toBe(p);
    render(root, view("Bob"));
    expect(p.textContent).toBe("Hello Bob!");
    expect(comments(root)).toEqual([]);
  });

  it("splits adjacent primitive holes that parsing merged into one text node", () => {
    const root = document.createElement("div");
    root.innerHTML = `<p>AdaLovelace</p>`;
    const view = (a: string, b: string) => html`<p>${a}${b}</p>`;
    expect(adopt(root, view("Ada", "Lovelace"))).toBe(true);
    expect(root.querySelector("p")!.textContent).toBe("AdaLovelace");
    render(root, view("Ada", "X"));
    expect(root.querySelector("p")!.textContent).toBe("AdaX");
    expect(comments(root)).toEqual([]);
  });

  it("splits keyed-list holes when parsing merged adjacent text", () => {
    const root = document.createElement("div");
    root.innerHTML = `<ul><li>AdaLovelace</li></ul>`;
    const first = root.querySelector("li")!;
    const view = (a: string, b: string) => html`<ul>${[html`<li key=${1}>${a}${b}</li>`]}</ul>`;
    expect(adopt(root, view("Ada", "Lovelace"))).toBe(true);
    expect(root.querySelector("li")).toBe(first);
    render(root, view("Ada", "X"));
    expect(root.querySelector("li")).toBe(first);
    expect(first.textContent).toBe("AdaX");
    expect(comments(root)).toEqual([]);
  });

  it("adopts nested fragments and keyed lists, keeping row identity", () => {
    const root = document.createElement("div");
    root.innerHTML = `<ul><li>A</li><li>B</li></ul>`;
    const first = root.querySelector("li")!;
    const view = (rows: { id: number; text: string }[]) =>
      html`<ul>${rows.map((row) => html`<li key=${row.id}>${row.text}</li>`)}</ul>`;
    expect(
      adopt(
        root,
        view([
          { id: 1, text: "A" },
          { id: 2, text: "B" },
        ])
      )
    ).toBe(true);
    expect(root.querySelector("li")).toBe(first);
    render(
      root,
      view([
        { id: 2, text: "B" },
        { id: 1, text: "A!" },
      ])
    );
    expect(root.querySelectorAll("li")[1]).toBe(first);
    expect(first.textContent).toBe("A!");
    expect(comments(root)).toEqual([]);
  });

  it("adopts a nested template hole and updates it in place", () => {
    const root = document.createElement("div");
    root.innerHTML = `<p><b>x</b></p>`;
    const b = root.querySelector("b")!;
    const view = (t: string) => html`<p>${html`<b>${t}</b>`}</p>`;
    expect(adopt(root, view("x"))).toBe(true);
    expect(root.querySelector("b")).toBe(b);
    render(root, view("y"));
    expect(root.querySelector("b")).toBe(b);
    expect(b.textContent).toBe("y");
  });

  it("strips 4.x SSR comment markers and leaves a clean page", () => {
    const root = document.createElement("div");
    root.innerHTML = `<p title="a"><!--jabc123#0-->Ada<!--/jabc123#0--></p><ul><!--jabc123#1--><li><b><!--jabc123#2-->1<!--/jabc123#2--></b></li><!--/jabc123#1--></ul>`;
    const p = root.querySelector("p")!;
    const view = (title: string, name: string, n: number) =>
      html`<p title=${title}>${name}</p><ul>${[html`<li><b>${n}</b></li>`]}</ul>`;
    expect(adopt(root, view("a", "Ada", 1))).toBe(true);
    expect(root.querySelector("p")).toBe(p);
    expect(comments(root)).toEqual([]);
    expect(root.innerHTML).toBe(`<p title="a">Ada</p><ul><li><b>1</b></li></ul>`);
    render(root, view("b", "Bob", 2));
    expect(root.querySelector("p")).toBe(p);
    expect(p.textContent).toBe("Bob");
    expect(comments(root)).toEqual([]);
  });

  it("binds attributes, properties, and events on adopted nodes", () => {
    const root = document.createElement("div");
    root.innerHTML = `<button class="old">Go</button><input />`;
    const button = root.querySelector("button")!;
    const input = root.querySelector("input")!;
    let clicks = 0;
    expect(
      adopt(
        root,
        html`<button class=${"primary"} @click=${() => clicks++}>Go</button><input .value=${"Ada"} />`
      )
    ).toBe(true);
    expect(root.querySelector("button")).toBe(button);
    expect(button.getAttribute("class")).toBe("primary");
    expect(input.value).toBe("Ada");
    button.click();
    expect(clicks).toBe(1);
  });

  it("falls back to a fresh render when the SSR structure does not match", () => {
    const root = document.createElement("div");
    root.innerHTML = `<span>0</span>`;
    expect(adopt(root, html`<button>${0}</button>`)).toBe(false);
    expect(root.querySelector("span")).toBeNull();
    expect(root.querySelector("button")!.textContent).toBe("0");
    expect(comments(root)).toEqual([]);
  });

  it("adopts a root hole that starts a nested template", () => {
    const root = document.createElement("div");
    root.innerHTML = `<div>x<hr></div>`;
    const hr = root.querySelector("hr")!;
    const view = (t: string) => html`<div>${html`${t}<hr />`}</div>`;
    expect(adopt(root, view("x"))).toBe(true);
    expect(root.querySelector("hr")).toBe(hr);
    render(root, view("y"));
    expect(root.querySelector("hr")).toBe(hr);
    expect(root.querySelector("div")!.textContent).toBe("y");
  });

  it("adopts SVG markup in place", () => {
    const root = document.createElement("div");
    root.innerHTML = `<svg><circle r="1"></circle></svg>`;
    const circle = root.querySelector("circle")!;
    const view = (r: number) => html`<svg><circle r=${r}></circle></svg>`;
    expect(adopt(root, view(1))).toBe(true);
    expect(root.querySelector("circle")).toBe(circle);
    render(root, view(2));
    expect(root.querySelector("circle")).toBe(circle);
    expect(circle.getAttribute("r")).toBe("2");
  });

  it("leaves no comment markers after a client-only hydrate render", () => {
    const root = document.createElement("div");
    render(root, html`<p title=${"a"}>${"a"}</p><ul>${[1, 2].map((n) => html`<li key=${n}><b>${n}</b></li>`)}</ul>`);
    expect(comments(root)).toEqual([]);
    expect(root.innerHTML).toBe(`<p title="a">a</p><ul><li><b>1</b></li><li><b>2</b></li></ul>`);
  });
});
