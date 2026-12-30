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

  it.each<[string, (a: any) => ReturnType<typeof html>, string, any, any]>([
    ["with its text on a line of its own", (a) => html`<label>${a} <input></label>`, "<label>\n  Name <input>\n</label>", "Name", "Nom"],
    ["with a comment in front of a text", (a) => html`<p>Hello ${a} <input></p>`, "<p><!-- x -->Hello <!-- y -->Ada <input></p>", "Ada", "Bob"],
    ["with another value in front of a template", (a) => html`<p>${a}${a && html`<input>`}</p>`, "<p>1<input></p>", 2, 3],
    ["with a longer number", (a) => html`<p>${a}<input></p>`, "<p>1.50<input></p>", 1, 12],
    ["with a text in a <textarea>", (a) => html`<form><textarea .value=${a}></textarea><input></form>`, "<form><textarea>Hi</textarea><input></form>", "Hi", "Ho"],
    ["in a component that gets its content from the template", (a) => html`<x-card>${a} <input></x-card>`, "<x-card>Ada <input></x-card>", "Ada", "Bob"],
    ["with another component that drew itself already", (a) => html`<p>${a} <x-icon></x-icon><input></p>`, "<p>Ada <x-icon><svg></svg></x-icon><input></p>", "Ada", "Bob"],
    ["without a node of the app", (a) => html`<div>${[document.createElement("canvas"), html`<input title=${a}>`]}</div>`, "<div><input></div>", "a", "b"],
  ])("keeps the fields of a server %s", (_, view, server, now, later) => {
    const root = document.createElement("div"), right = document.createElement("div");
    root.innerHTML = server;
    const field = root.querySelector("input")!;
    field.value = "typed";
    expect(adopt(root, view(now))).toBe(true);
    for (const value of [now, later]) {
      render(root, view(value));
      render(right, view(value));
      expect(root.querySelector("input")).toBe(field);
      expect(field.value).toBe("typed");
      const text = root.querySelector("textarea"), icon = right.querySelector("x-icon");
      if (icon) icon.innerHTML = "<svg></svg>";
      if (text) expect(text.value).toBe(value);
      else expect(root.innerHTML).toBe(right.innerHTML);
    }
  });

  it("takes the space next to a value along when its row moves", () => {
    const view = (list: string[]) => html`<p>${list.map((k) => html`<b key=${k}>${k}</b> <i>${k}</i> `)}</p>`;
    const root = document.createElement("div");
    root.innerHTML = "<p><b>1</b> <i>1</i> <b>2</b> <i>2</i> </p>";
    const [one, two] = Array.from(root.querySelectorAll("b"));
    expect(adopt(root, view(["1", "2"]))).toBe(true);
    render(root, view(["2", "1"]));
    expect(root.innerHTML).toBe("<p><b>2</b> <i>2</i> <b>1</b> <i>1</i> </p>");
    expect(Array.from(root.querySelectorAll("b"))).toEqual([two, one]);
  });

  it("does not leave a button switched off when the server had another template with more text", () => {
    let clicks = 0;
    const view = (saving: boolean) => (saving ? html`<button disabled>${"Save"}…</button>` : html`<button @click=${() => clicks++}>${"Save"}</button>`);
    const root = document.createElement("div");
    root.innerHTML = "<button disabled>Save…</button>";
    expect(adopt(root, view(false))).toBe(false);
    root.querySelector("button")!.click();
    expect(root.innerHTML).toBe("<button>Save</button>");
    expect(clicks).toBe(1);
  });

  it.each<[string, () => ReturnType<typeof html>]>([
    // The server had another template, with a text that has this one inside. Its attributes would stay
    ['<a href="/unfollow">unfollow</a>', () => html`<a href="/follow">follow</a>`],
    ["<button disabled>Cannot save</button>", () => html`<button>save</button>`],
    ['<b class="hot">3 unread</b>', () => html`<b>${0} read</b>`],
    ["<button disabled>Saved</button>", () => html`<button>${"Save"}</button>`],
    ["<button disabled>Saved</button>", () => html`<button>Save ${""}</button>`],
    ["<i>5k</i>", () => html`<b>${5}</b>`],
    ['<b class="k">5k</b>', () => html`<b>${5}</b>`],
  ])("does not take %s for this template", (server, view) => {
    const root = document.createElement("div"), right = document.createElement("div");
    root.innerHTML = server;
    render(right, view());
    expect(adopt(root, view())).toBe(false);
    expect(root.innerHTML).toBe(right.innerHTML);
  });

  it.each<[string, string, (a: any) => ReturnType<typeof html>]>([
    ["one space where a comment of the template has two", "<p>Hello you<input></p>", (a) => html`<p>Hello <!-- x --> you${a}<input></p>`],
    ["an empty value next to a text", "<p> items<input></p>", (a) => html`<p>${a} items<input></p>`],
    ["an empty value after a text", "<p>Hello<input></p>", (a) => html`<p>Hello ${a}<input></p>`],
    ["a value with a space of its own", "<p>Ada items<input></p>", () => html`<p>${"Ada "}items<input></p>`],
  ])("knows %s", (_, server, view) => {
    const root = document.createElement("div");
    root.innerHTML = server;
    const field = root.querySelector("input");
    expect(adopt(root, view(""))).toBe(true);
    expect(root.querySelector("input")).toBe(field);
  });

  it("draws anew when a text of the template is not there, or one is left", () => {
    const view = (a: string) => html`<p>Hello ${a}</p>`;
    for (const server of ["<p>Bye Ada</p>", "<p></p>", "<p>Hello Ada!</p>", "<p>Hello Ada</p>more", "<p>Hello Ada</p><p></p>", "<p>Hello Ada<b></b></p>"]) {
      const root = document.createElement("div");
      root.innerHTML = server;
      expect(adopt(root, view("Ada")), server).toBe(false);
      expect(root.innerHTML).toBe("<p>Hello Ada</p>");
    }
    // Another value explains more text only in its own place
    for (const [server, then] of [
      ["<p>Bob. Bye<b></b></p>", (a: string) => html`<p>${a}.<b></b></p>`],
      ["<p>Bob<b></b> Bye</p>", (a: string) => html`<p>${a}<b></b></p>`],
    ] as const) {
      const root = document.createElement("div");
      root.innerHTML = server;
      expect(adopt(root, then("Ada")), server).toBe(false);
    }
  });

  it("keeps the place of an empty template in a list", () => {
    const view = (now: boolean) => html`<div>${[now ? html`<i>1</i>` : html`<b>2</b>`, html``]}<hr></div>`;
    const root = document.createElement("div");
    root.innerHTML = "<div><i>1</i><hr></div>";
    expect(adopt(root, view(true))).toBe(true);
    render(root, view(false));
    expect(root.innerHTML).toBe("<div><b>2</b><hr></div>");
  });

  it("keeps the text node that shows the same already, with what is selected in it", () => {
    const root = document.createElement("div");
    root.innerHTML = "<b>Ada</b>";
    const text = root.querySelector("b")!.firstChild;
    expect(adopt(root, html`<b>${"Ada"}</b>`)).toBe(true);
    expect(root.querySelector("b")!.firstChild).toBe(text);
  });

  it("knows a node of the app that is on the page already", () => {
    const root = document.createElement("div");
    root.innerHTML = "<div>\n<canvas></canvas> <input></div>";
    const chart = root.querySelector("canvas"), field = root.querySelector("input");
    expect(adopt(root, html`<div>${chart} <input></div>`)).toBe(true);
    expect(root.innerHTML).toBe("<div><canvas></canvas> <input></div>");
    expect([root.querySelector("canvas"), root.querySelector("input")]).toEqual([chart, field]);
    // What stands in front of it has to be known, as in front of any other element
    root.innerHTML = "<div>more<canvas></canvas></div>";
    expect(adopt(root, html`<div>${root.querySelector("canvas")}</div>`)).toBe(false);
    expect(root.innerHTML).toBe("<div><canvas></canvas></div>");
  });

  it("does not move a node of the app that is in its place", () => {
    const left: string[] = [];
    customElements.define("x-stays", class extends HTMLElement {
      disconnectedCallback() {
        left.push("left");
      }
    });
    const root = document.body.appendChild(document.createElement("div"));
    root.innerHTML = "<label>Name <input></label><div><x-stays></x-stays></div>";
    const field = root.querySelector("input")!, part = root.querySelector("x-stays");
    field.focus();
    expect(adopt(root, html`<label>Name ${field}</label><div>${[part]}</div>`)).toBe(true);
    expect(document.activeElement).toBe(field);
    expect(left).toEqual([]);
    root.remove();
  });

  it("knows a text of the page that is a value", () => {
    const root = document.createElement("div");
    root.innerHTML = "<input><div>Some <b>bold</b></div>";
    const field = root.querySelector("input"), inside = Array.from(root.querySelector("div")!.childNodes);
    const view = (list: Node[]) => html`<input><div>${list}</div>`;
    expect(adopt(root, view(inside))).toBe(true);
    expect(root.querySelector("input")).toBe(field);
    expect(Array.from(root.querySelector("div")!.childNodes).slice(0, 2)).toEqual(inside);
    render(root, view([...inside].reverse()));
    expect(root.innerHTML).toBe("<input><div><b>bold</b>Some </div>");
  });

  it("does not take an element of the app for one of the template", () => {
    const view = (rows: string[], total: Node) => html`<ul>${rows.map((row) => html`<li>${row}</li>`)}${rows[2] ? total : html`${total}`}</ul>`;
    for (const rows of [["a", "b"], ["a", "b", "c"]]) {
      const root = document.createElement("div");
      root.innerHTML = '<ul><li>a</li><li id="mine">Total 5</li></ul>';
      const total = root.querySelector("#mine")!;
      expect(adopt(root, view(rows, total))).toBe(false);
      expect(root.innerHTML).toBe(`<ul>${rows.map((row) => `<li>${row}</li>`).join("")}<li id="mine">Total 5</li></ul>`);
      expect(root.querySelector("#mine")).toBe(total);
    }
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
    const view = (text: string) => html`<p>${text}<span>b</span></p>`;
    expect(adopt(root, view(" "))).toBe(true);
    expect(root.querySelector("p")!.textContent).toBe(" b");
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
    const text = (value: string) => html`<p>${value}<span>b</span></p>`;
    expect(adopt(spaceRoot, text(" "))).toBe(true);
    expect(spaceRoot.querySelector("p")!.textContent).toBe(" b");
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
