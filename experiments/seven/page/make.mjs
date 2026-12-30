// node make.mjs, after `pnpm build` in the root: the page with two phones -> out/. It has the real code of this branch, one file, not minified
import { createRequire } from "node:module";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL(".", import.meta.url)), root = here + "../../../", out = here + "out/";
const { build } = createRequire(createRequire(root + "package.json").resolve("vite"))("esbuild");
const { jods, yjs } = JSON.parse(readFileSync(here + "../compare/sizes.json", "utf8"));
mkdirSync(out, { recursive: true });
await build({
  stdin: { contents: `export { store } from "./src/index"; export { JodsElement } from "./src/element/index"; export { html } from "./src/html/index"; export { history } from "./src/history/index"; export { persist, sync } from "./src/live/index"; export { serve } from "./src/live/serve";`, resolveDir: root },
  bundle: true, format: "esm", target: "es2022", charset: "utf8", minifySyntax: true, outfile: out + "jods.js", absWorkingDir: root, logLevel: "error",
  banner: { js: "// jods 7.0, trial from the branch claude/seven of github.com/clamstew/jods" },
  define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" },
});
const code = (file) => readFileSync(here + file, "utf8").trim().replace(/[\\`]|\$\{/g, "\\$&");
const app = readFileSync(here + "app.js", "utf8").replace("PAGE_CODE", () => code("../app/board.js")).replace("SERVER_CODE", () => code("server-code.js"));
writeFileSync(out + "app.js", app.replace("JODS_KB", (jods[1] / 1000).toFixed(1)).replace("YJS_KB", (yjs[1] / 1000).toFixed(1)));
copyFileSync(here + "index.html", out + "index.html");
for (const [from, to] of [["pip-happy-0", "pip"], ["duck-teal-bare", "dewey"]]) copyFileSync(`${root}docs/static/img/duck/${from}.webp`, `${out}${to}.webp`);
