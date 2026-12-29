// Bundles store + json + live + saved from the worktree source into ./jods.mjs (one copy of the engine)
import { createRequire } from "node:module";
const sv = "../../..";
const { build } = createRequire(createRequire(sv + "/scripts/trial/weigh.mjs").resolve("vite"))("esbuild");
await build({ stdin: { contents: `export { store, onUpdate, json } from "${sv}/src/index"; export { sync } from "${sv}/src/live/index"; export { saved } from "${sv}/src/live/saved";`, resolveDir: sv }, bundle: true, format: "esm", target: "es2020", define: { "process.env.NODE_ENV": '"production"' }, outfile: "jods.mjs" });
