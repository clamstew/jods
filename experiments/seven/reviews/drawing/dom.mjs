// jsdom globals, then the package in a folder. Usage: const j = await load(folder)
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const req = createRequire("/tmp/claude-0/s/136392346579/scratchpad/seven/r4/package.json");
const { JSDOM } = req("jsdom");
export const { window } = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
for (const k of ["window", "document", "HTMLElement", "customElements", "AbortController", "AbortSignal", "Event", "CustomEvent", "Node", "Element", "HTMLFormElement", "HTMLInputElement", "CSSStyleSheet"]) globalThis[k] = k === "window" ? window : window[k];
export const seven = "/tmp/claude-0/s/136392346579/scratchpad/seven/r4";
export const six = "/tmp/claude-0/s/136392346579/scratchpad/seven/n623/package";
export const load = async (folder, names = ["index", "element", "html"]) => {
  const out = {};
  for (const n of names) Object.assign(out, n === "html-hydrate" ? { hydrate: await import(pathToFileURL(path.join(folder, "dist", n + ".js")).href) } : await import(pathToFileURL(path.join(folder, "dist", n + ".js")).href));
  return out;
};
