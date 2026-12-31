/** @vitest-environment jsdom */
// A property that the browser writes in its own way is set again by each render, although nothing about it changed
import { expect, it } from "vitest";
import { html, render } from "../../html";
it("the HTML of an article stays when something else on the page changes", () => {
  const root = document.body.appendChild(document.createElement("main")), draw = (n: number, h: string) => render(root, html`<i>${n}</i><article .innerHTML=${h}></article>`);
  const text = "<p>It&#39;s here<br/></p>"; // as `marked` writes it
  draw(1, text);
  const p = root.querySelector("p");
  draw(2, text);
  expect(root.querySelector("p") === p).toBe(true);
  draw(3, "<p>new</p>"); expect(root.querySelector("article")!.innerHTML).toBe("<p>new</p>");
  root.querySelector("article")!.innerHTML = "somebody typed"; draw(3, "<p>new</p>"); expect(root.querySelector("article")!.innerHTML).toBe("<p>new</p>");
});
it("an address is not set again: a frame or a video would load again", () => {
  const root = document.body.appendChild(document.createElement("main")), draw = (n: number, src: string) => render(root, html`<i>${n}</i><img .src=${src}>`);
  let times = 0; const own = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!;
  Object.defineProperty(HTMLImageElement.prototype, "src", { ...own, set(v) { times++; own.set!.call(this, v); } });
  try { draw(1, "/a.png"); draw(2, "/a.png"); expect(times).toBe(1); draw(3, "/b.png"); expect(times).toBe(2); } finally { Object.defineProperty(HTMLImageElement.prototype, "src", own); }
});
