import { both, end } from "./br.mjs";
await both("render() of jods/html/hydrate keeps the elements?", async ({ hydrate, tick }) => {
  const { html, render } = hydrate;
  const main = document.querySelector("main"), b = main.querySelector("button"), i = main.querySelector("input");
  i.value = "typed"; i.focus();
  render(main, html`<button>${3} likes</button><input>`);
  await tick();
  return { sameButton: b === main.querySelector("button"), sameInput: i === main.querySelector("input"), typed: main.querySelector("input").value, focus: document.activeElement?.localName, html: main.innerHTML };
}, { body: `<main><button>3 likes</button><input></main>` });
await both("takeover: iframe, video, img, link with the same address", async ({ hydrate, JodsElement, tick }) => {
  const { html } = hydrate;
  const f = document.querySelector("iframe");
  let loads = 0, video = 0, img = 0;
  f.addEventListener("load", () => loads++);
  f.contentDocument.body.innerHTML = "<p>somebody typed here</p>";
  const v = document.querySelector("video"); v.addEventListener("emptied", () => video++); v.addEventListener("loadstart", () => video++);
  const m = document.querySelector("img"); m.addEventListener("load", () => img++);
  await new Promise(r => setTimeout(r, 200));
  loads = video = img = 0;
  class S extends JodsElement { static hydrate = true; render() { return html`<iframe src=${"about:srcdoc"} srcdoc=${"<p>hi</p>"}></iframe><video src=${"/v.mp4"}></video><img src=${"data:image/gif;base64,R0lGODlhAQABAAAAACw="}>`; } }
  S.define("s-media");
  await new Promise(r => setTimeout(r, 300));
  return { same: f === document.querySelector("iframe"), loads, video, img, inside: f.contentDocument?.body.innerHTML };
}, { body: `<s-media><iframe src="about:srcdoc" srcdoc="<p>hi</p>"></iframe><video src="/v.mp4"></video><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></s-media>` });
end();
