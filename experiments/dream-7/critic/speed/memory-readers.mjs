// node --expose-gc memory-readers.mjs <lib>    50,000 rows, each has one reader that reads three keys: what do the notes about readers cost?
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { resolve } from "node:path";
const D = resolve(import.meta.dirname, "../.."), { buildSync } = createRequire("/tmp/jods-bench/package.json")("esbuild"), n = process.argv[2], real = n === "base-jods";
const src = real ? D + "/main/src/core/store/engine.ts" : D + (/^full/.test(n) ? "/critic/" : "/protos/") + n + "/lib/index.ts", out = import.meta.dirname + "/memr-" + n + ".gen.mjs";
buildSync({ stdin: { contents: `export * from ${JSON.stringify(src)};`, resolveDir: D }, bundle: true, format: "esm", outfile: out, logLevel: "error", define: { "process.env.NODE_ENV": '"production"' } });
const L = await import(out), mb = () => { for (let i = 0; i < 4; i++) gc(); return process.memoryUsage().heapUsed / 1e6; };
const s = (L.store || L.createStore)({ rows: Array.from({ length: 50000 }, (_, i) => ({ id: i, a: "a" + i, b: i })) }), rows = [...s.rows]; for (const r of rows) void r.id; const start = mb();
const all = rows.map((r) => { const one = real ? { on: 1, a: 1, l: [], f() {} } : { on: new Set(), run() {} }; L.watch(one, () => [r.id, r.a, r.b]); return one; });
console.log(n.padEnd(14), "notes of 50,000 readers:", (mb() - start).toFixed(1), "MB", all.length);
