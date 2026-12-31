// node experiments/seven/random/bundle.mjs: puts what the tests here need into jods.mjs, straight from src
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../..", import.meta.url));
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild");
const src = root + "src/";
// All the tabs of these tests share one module. In a browser each has its own, so none knows when the others began: only their clocks say it
const pages = { name: "pages", setup: (b) => b.onLoad({ filter: /live.changes\.ts$/ }, ({ path }) => {
  const text = readFileSync(path, "utf8"), alone = text.replace("Math.min(newest - 1, 4e12 - Date.now())", "4e12 - Date.now()");
  if (alone === text) throw Error("start() is another one now");
  // FORGET=2: remembers only the last 2 deletions instead of 999, so that these short programs get there too
  const few = process.env.FORGET, text2 = few ? alone.replaceAll("999", few).replace("1998", 2 * few) : alone;
  if (few && text2 === alone) throw Error("forget() is another one now");
  return { contents: text2, loader: "ts" };
}) };
await build({ stdin: { contents: `export { store, onUpdate, json, computed } from "${src}index"; export { history } from "${src}history/index"; export { record, build, all } from "${src}live/changes"; export { persist, sync } from "${src}live/index"; export { isWhole } from "${src}live/saved"; export { persist as small } from "${src}persist/index"; export { serve, persist as keep } from "${src}live/server"; export { flush } from "${src}core/store/engine";`, resolveDir: root }, bundle: true, format: "esm", platform: "node", target: "es2022", plugins: [pages], define: { "process.env.NODE_ENV": '"production"' }, outfile: fileURLToPath(new URL("jods.mjs", import.meta.url)) });
