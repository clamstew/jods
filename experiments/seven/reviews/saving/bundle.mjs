// Puts what the programs here need into jods.mjs, straight from src of my copy: node bundle.mjs [out]
import { createRequire } from "node:module";
const root = "/tmp/claude-0/s/136392346579/scratchpad/seven/r3/", src = root + "src/";
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild");
await build({ stdin: { contents: `export { store, onUpdate, json, computed, flush } from "${src}index"; export { history } from "${src}history/index"; export { record, build, all } from "${src}live/changes"; export { persist, sync } from "${src}live/index"; export { persist as small } from "${src}persist/index"; export { serve, persist as keep } from "${src}live/server";`, resolveDir: root }, bundle: true, format: "esm", platform: "node", target: "es2022", define: { "process.env.NODE_ENV": '"production"' }, outfile: process.argv[2] || "/tmp/claude-0/s/136392346579/scratchpad/seven/night18/w3/jods.mjs", logLevel: "error" });
