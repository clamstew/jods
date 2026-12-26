// Plants each mistake into a copy of its app and asks: does the plugin find it, does tsc --strict, does the checker of jods-mcp?
//   try-mistakes.mjs [file with the mistakes] [-v]
import { createRequire } from "node:module"; import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
import { compile, readApp } from "./plugin/index.mjs"; import { root, ts } from "./plugin/templates.mjs";
const file = process.argv[2]?.endsWith(".mjs") ? process.argv[2] : "mistakes.mjs", v = process.argv.includes("-v");
const { mistakes } = await import(pathToFileURL(join(import.meta.dirname, file)));
const { build } = createRequire("/tmp/jods-bench/package.json")("esbuild"), work = mkdtempSync(join(import.meta.dirname, "tmp-mistakes-"));
await build({ entryPoints: [join(root, "packages/mcp/src/check.ts")], bundle: true, platform: "node", format: "esm", outfile: join(work, "mcp.mjs"), external: ["typescript"], logLevel: "silent", plugins: [{ name: "ts", setup(b) { b.onResolve({ filter: /^typescript$/ }, () => ({ path: "ts", namespace: "ts" })); b.onLoad({ filter: /.*/, namespace: "ts" }, () => ({ contents: "export default globalThis.ts" })); } }] });
globalThis.ts = ts; const { checkJodsUsage } = await import(pathToFileURL(join(work, "mcp.mjs")));
const tsc = (entry) => { const { program, files } = readApp([entry]); return files.flatMap((f) => [...program.getSyntacticDiagnostics(f), ...program.getSemanticDiagnostics(f)]).map((d) => `${d.file.fileName.split("/").pop()}:${d.file.getLineAndCharacterOfPosition(d.start).line + 1} TS${d.code} ${ts.flattenDiagnosticMessageText(d.messageText, " ").slice(0, 110)}`); };
const mcp = (d) => readdirSync(d).filter((f) => /\.ts$/.test(f)).flatMap((f) => checkJodsUsage({ snippet: readFileSync(join(d, f), "utf8") }).findings.map((x) => `${f}:${x.line ?? "?"} ${x.rule}`));
const score = { plugin: 0, tsc: 0, "jods-mcp": 0 }, base = {};
console.log("mistake".padEnd(58), "plugin tsc  mcp");
for (const m of mistakes) {
  const d = join(work, "a" + m.n); cpSync(m.from === "bench" ? join(root, "bench/agents/solutions/jods", m.app) : join(import.meta.dirname, "apps", m.app), d, { recursive: true, filter: (f) => !/node_modules/.test(f) });
  base[m.app] ??= { tsc: tsc(join(d, "main.ts")), mcp: mcp(d) };
  for (const [f, a, b] of m.edits) { const p = join(d, f), text = readFileSync(p, "utf8"); if (!text.includes(a)) throw Error(`${m.n}: not found: ${a}`); writeFileSync(p, text.replace(a, () => b)); }
  let found; try { found = compile([join(d, "main.ts")], { check: "warn", templates: false, state: false }).problems.map((p) => `${p.at.file.split("/").pop()}:${p.at.line}:${p.at.column} ${p.rule}: ${p.text}`); } catch (e) { found = []; console.log(e.stack.slice(0, 400)); }
  const byTsc = tsc(join(d, "main.ts")).filter((x) => !base[m.app].tsc.includes(x)), byMcp = mcp(d).filter((x) => !base[m.app].mcp.some((y) => y.split(" ")[1] === x.split(" ")[1]));
  score.plugin += !!found[0]; score.tsc += !!byTsc[0]; score["jods-mcp"] += !!byMcp[0];
  console.log(`${String(m.n).padStart(2)} ${m.name}`.padEnd(58), found[0] ? "yes   " : "-     ", byTsc[0] ? "yes " : "-   ", byMcp[0] ? "yes" : "-");
  if (v) for (const x of [...found.map((f) => "plugin  " + f), ...byTsc.map((f) => "tsc     " + f), ...byMcp.map((f) => "mcp     " + f)]) console.log("       " + x);
}
console.log(score, "of", mistakes.length, " before any edit, tsc says", Object.values(base).flatMap((b) => b.tsc).length, "and jods-mcp", Object.values(base).flatMap((b) => b.mcp).length);
rmSync(work, { recursive: true, force: true });
