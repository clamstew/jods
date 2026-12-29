/**
 * SSR-walk adapter: adopt server HTML, strip markers, then update with the
 * 5.0 single-text-node runtime.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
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

  it.each<[string, (a: string, b: string) => ReturnType<typeof html>, string]>([
    ["two values", (a, b) => html`<p>${a} ${b}</p>`, "<p>Ada Lovelace</p>"],
    ["a value and an element", (a, b) => html`<p>${a} <b>${b}</b></p>`, "<p>Ada <b>Lovelace</b></p>"],
    ["an element and a value", (a, b) => html`<p><b>${a}</b> ${b}</p>`, "<p><b>Ada</b> Lovelace</p>"],
    ["values in a row of a list", (a, b) => html`<p>${[a, b].map((x) => html`${x} `)}</p>`, "<p>Ada Lovelace </p>"],
    ["values on two lines", (a, b) => html`<p>${a}
      ${b}</p>`, "<p>Ada\n      Lovelace</p>"],
  ])("keeps the space between %s", (_, view, server) => {
    // With the values of the server, and with other ones: the visitor has saved something.
    for (const [a, b] of [["Ada", "Lovelace"], ["Grace", "Hopper"], ["", ""]]) {
      const root = document.createElement("div");
      root.innerHTML = server;
      const p = root.querySelector("p");
      adopt(root, view(a, b));
      expect(root.innerHTML).toBe(server.replace("Ada", a).replace("Lovelace", b));
      expect(root.querySelector("p")).toBe(p);
      render(root, view("Alan", "Turing"));
      expect(root.innerHTML).toBe(server.replace("Ada", "Alan").replace("Lovelace", "Turing"));
      expect(root.querySelector("p")).toBe(p);
    }
  });

  it("does not take another template for this one when its text is another", () => {
    const view = (ready: boolean) => html`<form>${ready ? html`<button>Save</button>` : html`<button disabled>Loading</button>`}</form>`;
    const root = document.createElement("div");
    root.innerHTML = "<form><button disabled>Loading</button></form>";
    adopt(root, view(true));
    expect(root.innerHTML).toBe("<form><button>Save</button></form>");
  });

  it("shows a node of the app that the server did not have", () => {
    const chart = document.createElement("canvas"), view = (n: number) => html`<div>${chart}</div><p>${n}</p>`;
    const root = document.createElement("div");
    root.innerHTML = "<div></div><p>1</p>";
    const p = root.querySelector("p");
    adopt(root, view(1));
    expect(root.innerHTML).toBe("<div><canvas></canvas></div><p>1</p>");
    render(root, view(2));
    expect(root.innerHTML).toBe("<div><canvas></canvas></div><p>2</p>");
    expect(root.querySelector("p")).toBe(p);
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

  it("falls back when an element has unexpected trailing children", () => {
    const root = document.createElement("div");
    root.innerHTML = `<div><p>Hello</p><span class="extra">UNEXPECTED</span></div>`;
    expect(adopt(root, html`<div><p>Hello</p></div>`)).toBe(false);
    expect(root.querySelector(".extra")).toBeNull();
    expect(root.innerHTML).toBe(`<div><p>Hello</p></div>`);
    expect(comments(root)).toEqual([]);
  });

  it("falls back when a keyed list is missing trailing items", () => {
    const root = document.createElement("div");
    root.innerHTML = `<ul><li>A</li></ul>`;
    const view = (rows: string[]) => html`<ul>${rows.map((text) => html`<li>${text}</li>`)}</ul>`;
    expect(adopt(root, view(["A", "B"]))).toBe(false);
    expect(root.querySelectorAll("li")).toHaveLength(2);
    expect(Array.from(root.querySelectorAll("li"), (li) => li.textContent)).toEqual(["A", "B"]);
    render(root, view(["A2", "B2"]));
    expect(Array.from(root.querySelectorAll("li"), (li) => li.textContent)).toEqual(["A2", "B2"]);
    expect(comments(root)).toEqual([]);
  });

  it("adopts a whitespace-only text hole without leaving an orphan node", () => {
    const root = document.createElement("div");
    root.innerHTML = `<p><!--j0#0--> <!--/j0#0--><span>b</span></p>`;
    const space = root.querySelector("p")!.childNodes[1];
    const view = (text: string) => html`<p>${text}<span>b</span></p>`;
    expect(adopt(root, view(" "))).toBe(true);
    expect(root.querySelector("p")!.textContent).toBe(" b");
    expect(root.querySelector("p")!.childNodes[0]).toBe(space);
    render(root, view("X"));
    expect(root.querySelector("p")!.textContent).toBe("Xb");
    expect(comments(root)).toEqual([]);
  });

  it("skips inter-element whitespace before a primitive hole in multiline SSR", () => {
    const root = document.createElement("div");
    root.innerHTML = `<div>
  <span>A</span>
  <!--j0#0-->42<!--/j0#0-->
</div>`;
    const span = root.querySelector("span")!;
    const view = (count: number) => html`<div>
  <span>A</span>
  ${count}
</div>`;
    expect(adopt(root, view(42))).toBe(true);
    expect(root.querySelector("span")).toBe(span);
    expect(root.querySelector("div")!.textContent).toContain("42");
    render(root, view(7));
    expect(root.querySelector("span")).toBe(span);
    expect(root.querySelector("div")!.textContent).toContain("7");
    expect(comments(root)).toEqual([]);
  });

  it("falls back when an empty nested template is followed by a missing list item", () => {
    const root = document.createElement("div");
    root.innerHTML = `<ul><li>A</li></ul>`;
    const view = () => html`<ul>${[html`<li>${"A"}</li>`, html``, html`<li>${"B"}</li>`]}</ul>`;
    expect(adopt(root, view())).toBe(false);
    expect(Array.from(root.querySelectorAll("li"), (li) => li.textContent)).toEqual(["A", "B"]);
    expect(comments(root)).toEqual([]);
  });
});

describe.skipIf(!existsSync(resolve(__dirname, "../../../dist/html-hydrate.js")))("built dist/html-hydrate.js", () => {
  const load = () => import(pathToFileURL(resolve(__dirname, "../../../dist/html-hydrate.js")).href);

  it("falls back on extra children, missing list items, and keeps a whitespace hole", async () => {
    const { html, render } = await load();
    const adopt = (root: ParentNode, result: { [key: symbol]: (root: ParentNode, hyd?: number) => boolean }) =>
      result[Symbol.for("jods.render")](root, 1);

    const extra = document.createElement("div");
    extra.innerHTML = `<div><p>Hello</p><span class="extra">UNEXPECTED</span></div>`;
    expect(adopt(extra, html`<div><p>Hello</p></div>`)).toBe(false);
    expect(extra.querySelector(".extra")).toBeNull();
    expect(extra.innerHTML).toBe(`<div><p>Hello</p></div>`);

    const list = document.createElement("div");
    list.innerHTML = `<ul><li>A</li></ul>`;
    const view = (rows: string[]) => html`<ul>${rows.map((text: string) => html`<li>${text}</li>`)}</ul>`;
    expect(adopt(list, view(["A", "B"]))).toBe(false);
    expect(Array.from(list.querySelectorAll("li"), (li) => li.textContent)).toEqual(["A", "B"]);
    render(list, view(["A2", "B2"]));
    expect(Array.from(list.querySelectorAll("li"), (li) => li.textContent)).toEqual(["A2", "B2"]);

    const spaceRoot = document.createElement("div");
    spaceRoot.innerHTML = `<p><!--j0#0--> <!--/j0#0--><span>b</span></p>`;
    const space = spaceRoot.querySelector("p")!.childNodes[1];
    const text = (value: string) => html`<p>${value}<span>b</span></p>`;
    expect(adopt(spaceRoot, text(" "))).toBe(true);
    expect(spaceRoot.querySelector("p")!.textContent).toBe(" b");
    expect(spaceRoot.querySelector("p")!.childNodes[0]).toBe(space);
    render(spaceRoot, text("X"));
    expect(spaceRoot.querySelector("p")!.textContent).toBe("Xb");
  });

  it("hydrates multiline primitive holes and falls back on an empty nested template rewind", async () => {
    const { html, render } = await load();
    const adopt = (root: ParentNode, result: { [key: symbol]: (root: ParentNode, hyd?: number) => boolean }) =>
      result[Symbol.for("jods.render")](root, 1);

    const multi = document.createElement("div");
    multi.innerHTML = `<div>
  <span>A</span>
  <!--j0#0-->42<!--/j0#0-->
</div>`;
    const span = multi.querySelector("span")!;
    const view = (count: number) => html`<div>
  <span>A</span>
  ${count}
</div>`;
    expect(adopt(multi, view(42))).toBe(true);
    expect(multi.querySelector("span")).toBe(span);
    render(multi, view(7));
    expect(multi.querySelector("span")).toBe(span);
    expect(multi.querySelector("div")!.textContent).toContain("7");

    const list = document.createElement("div");
    list.innerHTML = `<ul><li>A</li></ul>`;
    const rows = () => html`<ul>${[html`<li>${"A"}</li>`, html``, html`<li>${"B"}</li>`]}</ul>`;
    expect(adopt(list, rows())).toBe(false);
    expect(Array.from(list.querySelectorAll("li"), (li) => li.textContent)).toEqual(["A", "B"]);
  });
});
