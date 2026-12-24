import { createRequire } from "node:module"; import { writeFileSync } from "node:fs";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild"); const [src, out] = process.argv.slice(2);
const e = {}; for (const k of ["batch", "history", "element", "json", "computed"]) e[k] = `${src}/${k}/index.ts`; e.index = src + "/index.ts";
await build({ entryPoints: e, bundle: true, splitting: true, format: "esm", outdir: out, define: { "process.env.NODE_ENV": '"production"', "process.env.DEBUG": "undefined", "process.env.GITHUB_ACTIONS": "undefined" } }); writeFileSync(out + "/package.json", '{"type":"module"}');
