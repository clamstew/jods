// node --expose-gc memory.mjs <lib>    memory of a store with 50,000 rows, then with undo on, then after each row was read once. One library per process: they would share one heap
import { createRequire } from "node:module"; import { readFileSync } from "node:fs"; import { resolve } from "node:path";
const D = resolve(import.meta.dirname, "../.."), { buildSync } = createRequire("/tmp/jods-bench/package.json")("esbuild"), n = process.argv[2], at = D + (/^full/.test(n) ? "/critic/" : "/protos/") + n;
const alias = Object.fromEntries(Object.entries(JSON.parse(readFileSync(at + "/yard.json")).alias).map(([k, v]) => [k, resolve(at, v)])), out = import.meta.dirname + "/mem-" + n + ".gen.mjs";
buildSync({ stdin: { contents: 'export { store } from "jods"; export { history } from "jods/history";', resolveDir: D }, bundle: true, format: "esm", outfile: out, alias, logLevel: "error", define: { "process.env.NODE_ENV": '"production"' } });
const { store, history } = await import(out), mb = () => { for (let i = 0; i < 4; i++) gc(); return process.memoryUsage().heapUsed / 1e6; };
const rows = Array.from({ length: 50000 }, (_, i) => ({ id: i, a: "a" + i, tags: [i] })), start = mb(); const s = store({ rows }); const one = mb(); let sum = 0; for (const r of s.rows) sum += r.tags.length; const three = mb(); const h = history(s); s.rows[5].a = "b"; await 0; const two = mb();
console.log(n.padEnd(14), "store +" + (one - start).toFixed(1), "MB, every row read +" + (three - start).toFixed(1), "MB, undo on +" + (two - start).toFixed(1), "MB", sum, h.canUndo, s.rows.length);
