// What 6.2.3 does wrong and 7.0 does not: the list for a possible 6.2.4 in https://github.com/clamstew/jods/issues/698
//
//   node experiments/seven/for-6.2.4.mjs [folder with dist]      without a folder: this branch (pnpm build first)
//   mkdir x && cd x && npm init -y && npm i jods@6.2.3           then x/node_modules/jods is such a folder
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const require = createRequire(import.meta.url), { JSDOM } = require("jsdom"), { produce } = await import("immer").catch(() => ({}));
const { window } = new JSDOM("<!doctype html><body></body>", { url: "http://localhost/", pretendToBeVisual: true });
for (const k of ["window", "document", "HTMLElement", "customElements", "Node", "Element", "Event", "FormData", "DocumentFragment", "Comment", "Text", "NodeFilter", "MutationObserver", "HTMLTemplateElement", "localStorage"]) Object.defineProperty(globalThis, k, { value: k === "window" ? window : window[k], configurable: true, writable: true });
const dist = pathToFileURL(resolve(process.argv[2] || new URL("../..", import.meta.url).pathname, "dist") + "/");
const { store, json } = await import(dist + "index.js"), { history } = await import(dist + "history.js"), { html } = await import(dist + "html.js"), { define, JodsElement } = await import(dist + "element.js"), server = await import(dist + "html-hydrate.js");
const wait = () => new Promise((done) => setTimeout(done, 5)), T = JSON.stringify;
let wrong = 0, tags = 0;
const show = async (name, want, fn) => {
  let is;
  try { is = await fn(); } catch (e) { is = "throws: " + e.message; }
  if (T(is) !== T(want)) wrong++;
  console.log(T(is) === T(want) ? "ok    " : "WRONG ", name, T(is) === T(want) ? "" : `\n         ${T(is)}, not ${T(want)}`);
};
const element = async (render) => {
  const tag = "x-t" + ++tags;
  customElements.define(tag, class extends JodsElement { render() { return render(); } });
  const el = document.body.appendChild(document.createElement(tag));
  await wait();
  return el;
};

await show("1. <select value=>: other options and another value at once", "Rome", async () => {
  const cities = { ch: ["Bern", "Basel"], it: ["Milan", "Rome"] }, s = store({ country: "ch", city: "Bern" });
  const el = await element(() => html`<select value=${s.city}>${cities[s.country].map((c) => html`<option key=${c}>${c}</option>`)}</select>`);
  s.country = "it"; s.city = "Rome"; await wait();
  return el.querySelector("select").value;
});
await show("1. <select value=>: what somebody chose stays when something else changes", "m", async () => {
  const s = store({ size: "XXL", n: 0 }), el = await element(() => html`<select value=${s.size}><option>s</option><option>m</option></select>${s.n}`);
  el.querySelector("select").value = "m"; s.n++; await wait();
  return el.querySelector("select").value;
});
await show("2. json() after its copy was put into a store and changed there", { name: "Ann" }, () => {
  const s = store({ first: { name: "Ann" }, now: { name: "Ann" } });
  s.now = json(s.first); s.now.name = "Bob";
  s.now = json(s.first);
  return json(s.now);
});
await show("3. frozen data: read and change what is inside", [1, "b"], () => {
  const s = store({ rows: [] });
  s.rows = Object.freeze([Object.freeze({ n: 1, sub: Object.freeze({ t: "a" }) })]);
  const n = s.rows[0].n; s.rows[0].sub.t = "b";
  return [n, s.rows[0].sub.t];
});
if (produce) await show("3. Immer: change a row that produce() did not touch", ["x", "y"], () => {
  const s = store({ rows: [{ t: "a" }, { t: "b" }] });
  s.rows = produce(json(s.rows), (d) => void (d[0].t = "x")); s.rows[1].t = "y";
  return s.rows.map((r) => r.t);
});
await show("4. a list that is loaded again, and sorted and completed as before in the same moment, is no step for undo", [false, 0], async () => {
  const s = store({ rows: [] }), load = () => { s.rows = [{ id: 2, tags: [] }, { id: 1, tags: [] }]; s.rows.sort((a, b) => a.id - b.id).forEach((row) => row.tags.push("new")); };
  load(); await wait();
  const past = history(s);
  load(); await wait();
  return [past.canUndo, past.length];
});
await show("5. a list used directly: push()", "ab", async () => {
  const s = store({ tags: ["a"] }), el = await element(() => html`<p>${s.tags}</p>`);
  s.tags.push("b"); await wait();
  return el.querySelector("p").textContent;
});
await show("6. render() of jods/html/hydrate keeps the elements of the server", true, () => {
  const root = document.createElement("div");
  root.innerHTML = "<button>Buy</button>"; const button = root.querySelector("button");
  server.render(root, server.html`<button>${"Buy"}</button>`);
  return button === root.querySelector("button");
});
await show("7. a row that splice() took out, changed and put back: json() and the page say the same", "done done", () => {
  const s = store({ cards: [{ id: 1, column: "todo" }, { id: 2, column: "todo" }] }); json(s);
  const [card] = s.cards.splice(0, 1); card.column = "done"; s.cards.push(card);
  return `${s.cards[1].column} ${json(s).cards[1].column}`;
});
await show("8. .innerHTML= that the browser writes a little differently: the elements stay", true, async () => {
  const s = store({ n: 0 }), el = await element(() => html`<i>${s.n}</i><div .innerHTML=${"<p>It&#39;s</p>"}></div>`), p = el.querySelector("p");
  s.n++; await wait();
  return p === el.querySelector("p");
});
await show("9. a list in the middle of an attribute: push()", "tags: a,b", async () => {
  const s = store({ tags: ["a"] }), el = await element(() => html`<p title="tags: ${s.tags}"></p>`);
  s.tags.push("b"); await wait();
  return el.querySelector("p").title;
});
console.log(wrong ? `${wrong} wrong` : "all right");
process.exit(wrong ? 1 : 0);
