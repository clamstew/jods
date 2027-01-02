// node experiments/seven/random/sizes.mjs: what a page has to load, minified and gzipped
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
const root = fileURLToPath(new URL("../../..", import.meta.url));
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild");
const define = { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" };
const size = async (contents) => gzipSync((await build({ stdin: { contents, resolveDir: root }, bundle: true, minify: true, write: false, format: "esm", target: "es2020", define, conditions: ["production"], logLevel: "error" })).outputFiles[0].text, { level: 9 }).length;
const S = `export { store } from "./src/index";`, H = `export { history } from "./src/history/index";`, R = `export { sync } from "./src/live/index";`;
const [store, undo, sync, both] = await Promise.all([S, S + H, S + R, S + H + R].map(size));
console.log({ store, "+ undo": undo - store, "+ sync": sync - store, "+ both": both - store });
