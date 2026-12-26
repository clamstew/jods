import { createRequire } from "node:module"; import { spawnSync } from "node:child_process"; import { join } from "node:path"; import { rmSync } from "node:fs";
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild"); const out = join(import.meta.dirname, "out.mjs");
await build({ entryPoints: [join(import.meta.dirname, "person.ts")], bundle: true, format: "esm", target: "es2022", outfile: out, sourcemap: "inline", define: { "process.env.NODE_ENV": '"development"' } });
const { stdout, stderr } = spawnSync(process.execPath, ["--enable-source-maps", out], { encoding: "utf8" }); console.log(stdout + stderr); rmSync(out);
