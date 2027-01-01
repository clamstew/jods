// The browser writes some values in its own way: HTML with &#39;, an address. And a list can stand in the middle of a text
import { expect, it } from "vitest";
import { store } from "../../index";
import { html, render } from "../../html";

const place = () => document.body.appendChild(document.createElement("main"));

it("the HTML of an article stays when something else on the page changes", () => {
  const root = place(), draw = (n: number, h: string) => render(root, html`<i>${n}</i><article .innerHTML=${h}></article>`);
  const text = "<p>It&#39;s here<br/></p>"; // as `marked` writes it
  draw(1, text);
  const p = root.querySelector("p"), article = root.querySelector("article")!;
  draw(2, text);
  expect(root.querySelector("p")).toBe(p);
  draw(3, "<p>new</p>");
  expect(article.innerHTML).toBe("<p>new</p>");
  article.innerHTML = "something else wrote here";
  draw(4, "<p>new</p>");
  expect(article.innerHTML).toBe("<p>new</p>");
  draw(5, text);
  expect(article.innerHTML).toBe("<p>It's here<br></p>");
});

it("an address is not set again: a frame or a video would load again", () => {
  const root = place(), draw = (n: number, src: string) => render(root, html`<i>${n}</i><img .src=${src}>`);
  const own = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
  let times = 0;
  Object.defineProperty(HTMLImageElement.prototype, "src", { ...own, set(v) { times++; own.set!.call(this, v); } });
  try {
    draw(1, "/a.png");
    draw(2, "/a.png");
    expect(times).toBe(1);
    draw(3, "/b.png");
    expect(times).toBe(2);
  } finally {
    Object.defineProperty(HTMLImageElement.prototype, "src", own);
  }
});

it("a list in the middle of a text follows push(), in an attribute and in a property", () => {
  const s = store({ tags: ["a"] }), root = place();
  const draw = () => render(root, html`<p title="tags: ${s.tags}" class="x ${s.tags} y"></p><b .title="tags: ${s.tags}" .innerHTML="<i>${s.tags}</i>"></b>`);
  draw();
  s.tags.push("b");
  draw();
  const p = root.querySelector("p")!, b = root.querySelector("b")!;
  expect([p.title, p.className, b.title, b.innerHTML]).toEqual(["tags: a,b", "x a,b y", "tags: a,b", "<i>a,b</i>"]);
});

it("what other code did to an attribute stays, also with text around the value", () => {
  const root = place(), draw = (n: number) => render(root, html`<i>${n}</i><ul class="menu ${"left"}" style="color: ${"red"}"></ul>`);
  draw(1);
  const menu = root.querySelector("ul")!;
  menu.classList.add("show"); // a menu of Bootstrap opens
  menu.style.left = "20px";
  draw(2);
  expect([menu.className, menu.style.left]).toEqual(["menu left show", "20px"]);
});

it("an element of an app gets its text each time: it can depend on what it got before", () => {
  class Tabs extends HTMLElement {
    options: string[] = [];
    now = "";
    get active() { return this.now; }
    set active(v: string) { this.now = this.options.includes(v) ? v : ""; }
  }
  customElements.define("own-tabs", Tabs);
  const root = place(), draw = (options: string[]) => render(root, html`<own-tabs .options=${options} .active=${"b"}></own-tabs>`);
  draw([]);
  draw(["a", "b"]);
  expect(root.querySelector<Tabs>("own-tabs")!.active).toBe("b");
});

it("a text for `.style` and `.classList` is there again at the next render", () => {
  const root = place(), draw = (n: number) => render(root, html`<i>${n}</i><b .style=${"color: red"} .classList=${"x y"}></b>`);
  draw(1);
  const b = root.querySelector("b")!;
  b.style.color = "blue";
  b.classList.add("z");
  draw(2);
  expect([b.style.color, b.className]).toEqual(["red", "x y"]);
});

it("a list in the text of a field follows push(), until someone types", () => {
  const s = store({ tags: ["a"] }), root = place();
  const draw = () => render(root, html`<input value="tags: ${s.tags}">`);
  draw();
  const input = root.querySelector("input")!;
  s.tags.push("b");
  draw();
  expect(input.value).toBe("tags: a,b");
  input.value = "mine";
  s.tags.push("c");
  draw();
  expect(input.value).toBe("mine");
});

it("a property of an app with the name of an attribute follows, and so does the `.search` of a link", () => {
  const root = place(), draw = (m: string) => render(root, html`<div mode=${m} .mode=${m}></div><p state="open" .state=${m}></p><a href="/x" .search=${"?q=1"}></a>`);
  draw("a");
  draw("b");
  const [div, p] = [root.querySelector("div") as any, root.querySelector("p") as any];
  expect([div.mode, div.getAttribute("mode"), p.state]).toEqual(["b", "b", "b"]);
  draw("open");
  expect([div.mode, p.state]).toEqual(["open", "open"]);
  expect(root.querySelector("a")!.search).toBe("?q=1");
});

it("a text that comes again after something else is there again", () => {
  const root = place(), draw = (m: any) => render(root, html`<form .method=${m}></form>`), form = () => root.querySelector("form")!.getAttribute("method");
  const seen = ["bad", 0, "bad"].map((m) => (draw(m), form()));
  expect(seen).toEqual(["bad", "0", "bad"]);
});
