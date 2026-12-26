// Runs a bundle in jsdom. dom.mjs <bundle.js>
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { join } from "node:path";
const { JSDOM, VirtualConsole } = createRequire(join(import.meta.dirname, "../../main/package.json"))("jsdom");
export function page(code, name = "bundle") {
  const errors = [], vc = new VirtualConsole(); vc.on("jsdomError", (e) => errors.push(e)); vc.on("error", (...a) => errors.push(a[0]));
  const dom = new JSDOM('<!doctype html><body><div id="app"></div></body>', { runScripts: "outside-only", url: "http://localhost/", virtualConsole: vc, pretendToBeVisual: true });
  dom.window.crypto.randomUUID ??= () => Math.random().toString(36).slice(2);
  dom.window.eval(`(() => {${code}\n})()`);
  return { window: dom.window, document: dom.window.document, errors, close: () => dom.window.close() };
}
if (process.argv[1].endsWith("/dom.mjs")) {
  const p = page(readFileSync(process.argv[2], "utf8"));
  await new Promise((r) => setTimeout(r, 50));
  console.log(p.document.querySelector("#app").innerHTML, p.errors.map((e) => e?.detail?.stack || e?.stack || e));
  const input = p.document.querySelector("#app input"), f = p.document.querySelector("form");
  if (input) { for (const i of p.document.querySelectorAll("form input")) { i.value = "3"; i.dispatchEvent(new p.window.Event("input", { bubbles: true })); } f.requestSubmit(); }
  await new Promise((r) => setTimeout(r, 50));
  console.log(p.document.querySelector("#app").innerHTML, p.errors.map((e) => e?.detail?.stack || e?.stack || e));
  p.close(); process.exit();
}
