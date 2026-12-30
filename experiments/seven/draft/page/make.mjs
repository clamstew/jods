// node make.mjs [folder]: builds jods.js, the parts of the library that this page uses, from the sources. Readable, about 25 kB with gzip.
// Then serve this folder. Inside of claude.ai the page can ask Claude; elsewhere a stand-in answers.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../../../", import.meta.url)), here = process.argv[2] || fileURLToPath(new URL("./", import.meta.url));
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild");
await build({
  stdin: {
    contents: `export { store, json } from "./src/index"; export { define } from "./src/element"; export { html } from "./src/html"; export { history } from "./src/history";
      export { persist } from "./src/persist"; export { draft } from "./src/draft";`,
    resolveDir: root,
  },
  bundle: true, format: "esm", target: "es2022", define: { "process.env.NODE_ENV": '"production"' }, outfile: here + "/jods.js",
  banner: { js: "// jods 7, a trial, with draft(): https://github.com/clamstew/jods/tree/claude/seven-draft. MIT license. Built by make.mjs" },
});
