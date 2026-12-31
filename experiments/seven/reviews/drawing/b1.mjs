import { both, end } from "./br.mjs";
await both("store list", async ({ store, html, JodsElement, tick }) => {
  const s = store({ tags: ["a", "b"] });
  class T extends JodsElement { render() { return html`<p>${s.tags}</p>`; } }
  T.define("t-tags");
  const el = document.createElement("t-tags");
  document.body.append(el);
  const before = el.textContent;
  s.tags.push("c");
  await tick();
  return [before, el.textContent, navigator.userAgent, typeof Element.prototype.moveBefore];
});
end();
