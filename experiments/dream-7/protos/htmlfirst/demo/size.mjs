import { bundle } from "./browser.mjs"; import { gzipSync } from "node:zlib"; import { writeFileSync, mkdirSync } from "node:fs";
mkdirSync("/tmp/yard-htmlfirst", { recursive: true });
for (const [name, code] of Object.entries({ "page, draw": 'export { page, draw } from "jods"', "with component": 'export { page, draw, component } from "jods"', "with saved": 'export { page, draw } from "jods"; export { saved } from "jods/saved"', "with saved, history": 'export { page, draw } from "jods"; export { saved } from "jods/saved"; export { history } from "jods/history"', "lit-html, live, repeat": 'export { html, render, nothing } from "lit-html"; export { live } from "lit-html/directives/live.js"; export { repeat } from "lit-html/directives/repeat.js"' })) {
  const f = "/tmp/yard-htmlfirst/entry.ts"; writeFileSync(f, code);
  const size = async (dev) => gzipSync(await bundle(f, dev, { minify: true }), { level: 9 }).length;
  console.log(name.padEnd(26), await size(false), "B, while developing", await size(true), "B");
}
