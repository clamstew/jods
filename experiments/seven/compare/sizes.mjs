// node sizes.mjs: what a visitor downloads for the team board of ../app, and for the same one with Preact and Yjs (yjs-app.jsx) -> sizes.json
// First `pnpm build` in the root, and here: npm i --prefix . --no-save preact@10 yjs@13 y-websocket@3 y-indexeddb@9 (without --prefix npm changes the root)
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../../", import.meta.url)), dist = root + "dist/";
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild");
const size = async (file, alias) => {
  const { outputFiles: [{ text }] } = await build({ entryPoints: [fileURLToPath(new URL(file, import.meta.url))], alias, bundle: true, minify: true, write: false, format: "esm", target: "es2022", jsx: "automatic", jsxImportSource: "preact", define: { "process.env.NODE_ENV": '"production"' }, conditions: ["production"], nodePaths: process.env.MODULES ? [process.env.MODULES] : undefined, logLevel: "error" });
  return [text.length, gzipSync(text, { level: 9 }).length];
};
const lines = (file) => readFileSync(new URL(file, import.meta.url), "utf8").split("\n").filter((line) => line.trim() && !line.startsWith("//")).length;
const jods = await size("../app/board.js", Object.fromEntries([["jods", "index"], ["jods/element", "element"], ["jods/html", "html"], ["jods/history", "history"], ["jods/live", "live"]].map(([name, f]) => [name, `${dist}${f}.js`])));
const yjs = await size("yjs-app.jsx");
console.log("jods 7        ", jods.join(" minified, "), "gzip,", lines("../app/board.js"), "lines on the page");
console.log("Preact and Yjs", yjs.join(" minified, "), "gzip,", lines("yjs-app.jsx"), "lines on the page");
writeFileSync(new URL("sizes.json", import.meta.url), JSON.stringify({ jods, yjs }) + "\n");
