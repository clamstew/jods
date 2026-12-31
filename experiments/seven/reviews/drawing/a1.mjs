import { load, seven, six } from "./dom.mjs";
for (const [name, dir] of [["7", seven], ["6.2.3", six]]) {
  const { store, html, define, JodsElement } = await load(dir);
  const s = store({ tags: ["a", "b"] });
  const tag = "t-tags" + name.replace(/\./g, "");
  class T extends JodsElement { render() { return html`<p>${s.tags}</p>`; } }
  T.define(tag);
  const el = document.createElement(tag);
  document.body.append(el);
  const before = el.textContent;
  s.tags.push("c");
  await new Promise(r => setTimeout(r, 5));
  console.log(name, before, "->", el.textContent);
}
