// Random trees against a fresh drawing, and each wrong call that has to be loud. node tests/view.mjs [rounds]
import { createRequire } from "node:module";
import { join } from "node:path";
import assert from "node:assert/strict";

const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const { JSDOM } = createRequire(join(import.meta.dirname, "../../../main/package.json"))("jsdom");
const lib = join(import.meta.dirname, "../lib");
const code = (
  await build({
    stdin: { contents: `export * from "./index.ts"; export { flush } from "./state.ts"; export * from "./jsx-runtime.ts";`, resolveDir: lib, loader: "ts" },
    bundle: true, format: "esm", write: false,
  })
).outputFiles[0].text;
const { window } = new JSDOM("<!doctype html><body><div id=app></div></body>");
globalThis.window = window;
globalThis.document = window.document;
globalThis.SVGElement = window.SVGElement;
globalThis.addEventListener = window.addEventListener.bind(window);
let reported = [];
globalThis.reportError = (error) => reported.push(error);
const { jsx, jsxs, Fragment, mount, state, flush, focus, remove, saved, action, query } = await import("data:text/javascript," + encodeURIComponent(code));

let seed = Number(process.argv[3] ?? 7);
const random = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648), Math.floor((seed / 2147483648) * n));
const div = document.querySelector("#app");

/** A random description. `keys` of a list are letters in a random order. */
const tree = (depth) => {
  const what = random(depth > 2 ? 3 : 7);
  if (what === 0) return `t${random(3)}`;
  if (what === 1) return [null, false, undefined, 0, ""][random(5)];
  if (what === 2) return { el: ["b", "i"][random(2)], class: random(3), kids: [] };
  if (what < 5) return { el: ["p", "div"][random(2)], class: random(2), kids: Array.from({ length: random(4) }, () => tree(depth + 1)) };
  if (what === 5) return { group: Array.from({ length: random(3) }, () => tree(depth + 1)) };
  const keys = [..."abcdefgh"].filter(() => random(2)).sort(() => random(3) - 1);
  return { list: keys.map((key) => ({ key, el: "li", class: random(2), kids: [key, tree(depth + 1)] })) };
};
const show = (it) => {
  if (it?.list) return it.list.map(show);
  if (it?.group) return jsxs(Fragment, { children: it.group.map(show) });
  if (it?.el) {
    const props = it.class ? { class: `c${it.class}` } : {};
    return it.kids.length === 1 ? jsx(it.el, { ...props, children: show(it.kids[0]) }, it.key) : jsxs(it.el, { ...props, children: it.kids.map(show) }, it.key);
  }
  return it;
};
const rounds = Number(process.argv[2] ?? 3000);
let current = tree(0);
const s = state({ n: 0 });
const stop = mount(div, () => (s.n, show(current)));
for (let i = 0; i < rounds; i++) {
  const was = current;
  current = tree(0);
  const rows = new Map([...div.children].filter((el) => el.localName === "li").map((el) => [el.firstChild.data, el]));
  s.n++;
  flush();
  const fresh = document.createElement("div");
  mount(fresh, () => show(current))();
  const other = document.createElement("div");
  const stopOther = mount(other, () => show(current));
  assert.equal(div.innerHTML, other.innerHTML);
  stopOther();
  assert.equal(fresh.innerHTML, "", "taking it away leaves nothing");
  if (current?.list && was?.list)
    for (const el of div.children) if (rows.has(el.firstChild.data)) assert.equal(el, rows.get(el.firstChild.data), "a row keeps its element");
}
assert.deepEqual(reported, []);
stop();
console.log(`${rounds} random trees are right`);

// What an app could do wrong. Each has to throw, or to land in reportError.
const item = state({ name: "Tent", packed: false, size: 3, tags: ["a"], when: null, rows: [{ on: true }] });
const input = (props) => jsx("input", props);
const wrong = {
  "bind to a value": () => input({ bind: item.name }),
  "bind to a computed value": () => input({ bind: () => item.name + "!" }),
  "bind to a plain object": () => { const plain = { name: "x" }; return input({ bind: () => plain.name }); },
  "bind to what some() finds": () => { return input({ type: "checkbox", bind: () => item.rows.some((row) => row.on) }); },
  "state() in a view": () => state({ open: false }) && null,
  "bind a number to a text field": () => input({ bind: () => item.size }),
  "bind a text to a checkbox": () => input({ type: "checkbox", bind: () => item.name }),
  "bind on a div": () => jsx("div", { bind: () => item.name }),
  "value without onInput": () => input({ value: item.name }),
  "value with onChange in a text field": () => input({ value: item.name, onChange() {} }),
  "a function as an attribute": () => jsx("button", { disabled: () => true }),
  "a call instead of a handler": () => jsx("button", { onClick: "save()" }),
  "a change while drawing": () => jsx("button", { onClick: item.size++ }),
  "a list without keys": () => jsx("ul", { children: item.tags.map((tag) => jsx("li", { children: tag })) }),
  "the same key twice": () => jsx("ul", { children: [1, 1].map((key) => jsx("li", {}, key)) }),
  "an object as a text": () => jsx("p", { children: item }),
  "a function as a text": () => jsx("p", { children: () => 1 }),
  "style as an object": () => jsx("p", { style: { color: "red" } }),
};
let loud = 0;
for (const [name, view] of Object.entries(wrong)) {
  const place = document.createElement("div");
  assert.throws(() => mount(place, view), (error) => (console.log(`  ${name}: ${error.message}`), true), name);
  loud++;
}
for (const [name, call] of Object.entries({
  "a Map in state": () => (item.when = new Map()),
  "a Date in state": () => (item.when = new Date()),
  "a Set in the first data": () => state({ tags: new Set() }).tags,
  "state of a number": () => state(5),
  "mount without a place": () => mount("#nothing", () => null),
  "focus without an element": () => focus("#nothing"),
  "saved list without listOf": () => saved("x", { items: [] }),
})) {
  assert.throws(call, (error) => (console.log(`  ${name}: ${error.message}`), true), name);
  loud++;
}
console.log(`${loud} wrong calls are loud`);

// A view that throws once does not stop the page.
const broken = state({ on: false });
const place = document.createElement("div");
mount(place, () => { if (broken.on) throw new Error("broken"); return `fine ${s.n}`; });
broken.on = true; flush();
assert.equal(reported.length, 1);
broken.on = false; s.n = 5; flush();
assert.equal(place.textContent, "fine 5");
console.log("a view that throws is reported, and draws again after");

// An onInput next to bind sees the new state.
{
  const form = state({ name: "" });
  const seen = [];
  const place = document.createElement("div");
  mount(place, () => jsx("input", { onInput: () => seen.push(form.name), bind: () => form.name }));
  place.firstChild.value = "Ada";
  place.firstChild.dispatchEvent(new window.Event("input"));
  assert.deepEqual(seen, ["Ada"]);
  console.log("onInput comes after bind");
}

// An element that is made once and used in two places and many drawings.
{
  const hint = jsx("b", { children: "hint" });
  const box = jsxs("div", { children: ["a", hint, "b"] });
  const one = state({ n: 0 });
  const place = document.createElement("div");
  mount(place, () => jsxs("p", { children: [hint, one.n, one.n % 2 ? hint : null, box] }));
  for (let i = 1; i < 6; i++) {
    one.n = i;
    flush();
    assert.equal(place.innerHTML, `<p><b>hint</b>${i}${i % 2 ? "<b>hint</b>" : ""}<div>a<b>hint</b>b</div></p>`);
  }
  console.log("the same element can be used twice, and again");
}

// A key next to elements without one: a new key is a new element, and 0 is no place.
{
  const step = state({ at: 0 });
  const place = document.createElement("div");
  mount(place, () => jsxs("form", { children: [jsx("p", { children: step.at }), jsx("input", {}, step.at), jsx("b", {})] }));
  const field = place.querySelector("input");
  step.at = 1;
  flush();
  assert.equal(place.innerHTML, "<form><p>1</p><input><b></b></form>");
  assert.notEqual(place.querySelector("input"), field);
  console.log("a key can change next to elements without one");
}

// ref: called when the element is new, and what it gives when it goes, also deep inside.
{
  const log = [];
  const on = state({ is: true });
  const place = document.createElement("div");
  const ref = (el) => (log.push("new " + el.localName), () => log.push("gone"));
  mount(place, () => (on.is ? jsx("div", { children: jsx("p", { children: jsx("canvas", { ref }) }) }) : "nothing"));
  on.is = false; flush();
  assert.deepEqual(log, ["new canvas", "gone"]);
  assert.equal(place.innerHTML, "nothing");
  console.log("ref hears of the end");
}

{
  const place = document.createElement("div");
  mount(place, () => jsx("svg", { viewBox: "0 0 9 9", children: jsxs("g", { children: [jsx("path", { d: "M0 0" }), jsx("foreignObject", { children: jsx("p", {}) })] }) }));
  assert.deepEqual([...place.querySelectorAll("*")].map((el) => el.namespaceURI.slice(-4)), ["/svg", "/svg", "/svg", "/svg", "html"]);
  console.log("svg has its own kind of elements");
}
