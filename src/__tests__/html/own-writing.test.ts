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
