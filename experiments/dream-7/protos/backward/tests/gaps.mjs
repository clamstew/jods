// Wrong or odd calls that stay silent: the list for REPORT.md is checked here. node tests/gaps.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild");
const { JSDOM } = createRequire(join(import.meta.dirname, "../../../main/package.json"))("jsdom");
const code = (await build({ stdin: { contents: `export * from "./index.ts"; export { flush } from "./state.ts"; export * from "./jsx-runtime.ts";`, resolveDir: join(import.meta.dirname, "../lib"), loader: "ts" }, bundle: true, format: "esm", write: false })).outputFiles[0].text;
const { window } = new JSDOM("<!doctype html><body></body>");
Object.assign(globalThis, { window, document: window.document, SVGElement: window.SVGElement, addEventListener() {}, reportError: (e) => console.log("   reported:", e.message) });
const lib = await import("data:text/javascript," + encodeURIComponent(code));
const { state, mount, jsx, jsxs, flush, history } = lib;
const show = (view) => { const div = document.createElement("div"); mount(div, view); return div; };
{
  const list = state({ items: [] });
  const div = show(() => jsx("p", { children: list.items.map((item) => item.name).join() }));
  const item = { name: "a" };
  list.items.push(item);
  flush();
  item.name = "b"; // the plain object, not the one in the state
  await null;
  console.log(`1. a change of the plain object after push: the page shows "${div.textContent}", the data is "${list.items[0].name}"`);
}
{
  const line = state({ quantity: 1 });
  const div = show(() => jsx("input", { type: "number", bind: () => line.quantity }));
  div.firstChild.value = "";
  div.firstChild.dispatchEvent(new window.Event("input"));
  console.log("2. an empty number field gives", line.quantity, "also if TypeScript was told `number`");
}
{
  const line = state({ quantity: null });
  const div = show(() => jsx("input", { type: "number", bind: () => line.quantity }));
  line.quantity = 5; flush();
  div.firstChild.value = ""; // what a browser reports for "1e"
  div.firstChild.dispatchEvent(new window.Event("input"));
  console.log("3. half a number (1e) is", line.quantity, "in the state, and setting null leaves the text in the field");
}
{
  await null;
  let plain = 0;
  const div = show(() => jsx("button", { onClick: () => plain++, children: plain }));
  div.firstChild.click();
  await null;
  console.log(`4. a plain variable is changed: the page shows ${div.textContent}, the variable is ${plain}`);
}
{
  const s = state({ a: 1, list: [{ id: 1, n: 1 }] });
  const steps = history(s);
  s.a = 2; await null; s.list[0].n = 2; await null;
  steps.undo(); steps.undo(); flush();
  console.log("5. undo twice:", JSON.stringify(s), "redo:", (steps.redo(), JSON.stringify(s)));
}
