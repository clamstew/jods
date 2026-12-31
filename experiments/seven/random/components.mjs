// Random programs with components, in a real browser: `node components.mjs [seconds] [react]`, SEED for one program, FROM for the first, BROWSER as in ../browser.mjs.
// After each step an element that is made new has to show the same as the one that was there all the time. react: the same with useJods() and React.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { launch } from "../browser.mjs";
const root = fileURLToPath(new URL("../../..", import.meta.url)), src = root + "src/";
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild"), react = process.argv[3] === "react";
const page = await build({
  entryPoints: [fileURLToPath(new URL(react ? "components-react.jsx" : "components.js", import.meta.url))], bundle: true, write: false, format: "iife", jsx: "automatic", tsconfigRaw: {}, define: { "process.env.NODE_ENV": '"production"' },
  alias: { jods: src + "index.ts", "jods/element": src + "element/index.ts", "jods/html": src + "html/index.ts", "jods/history": src + "history/index.ts", "jods/react": src + "react-integration.ts" },
});
const browser = await launch(), tab = await browser.newPage();
tab.on("pageerror", (e) => ((process.exitCode = 1), console.log("ERROR", e.stack.slice(0, 500))));
await tab.setContent("<!doctype html><body></body>");
await tab.evaluate((a) => (window.FROM = a), [+process.env.FROM || 1, (+process.argv[2] || 10) * 1000, +process.env.SEED]);
await tab.addScriptTag({ content: page.outputFiles[0].text });
const out = await tab.evaluate(() => window.run());
out.forEach((line) => console.log(line.slice(0, 700)));
if (out.length > 1) process.exitCode = 1;
await browser.close();
