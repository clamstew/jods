// node experiments/seven/random/bundle.mjs: puts what the tests here need into jods.mjs, straight from src
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../..", import.meta.url));
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild");
const src = root + "src/";
await build({ stdin: { contents: `export { store, onUpdate, json, computed } from "${src}index"; export { history } from "${src}history/index"; export { record, build, all } from "${src}live/changes"; export { sync, saved } from "${src}live/index"; export { isWhole } from "${src}live/saved"; export { serve, file } from "${src}live/server"; export { flush } from "${src}core/store/engine";`, resolveDir: root }, bundle: true, format: "esm", platform: "node", target: "es2022", define: { "process.env.NODE_ENV": '"production"' }, outfile: fileURLToPath(new URL("jods.mjs", import.meta.url)) });
