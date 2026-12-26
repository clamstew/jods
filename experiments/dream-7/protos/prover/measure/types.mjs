// What the hidden tests and TypeScript say about each app: node measure/types.mjs   -> work/types.json (no browser)
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { execFileSync, spawnSync } from "node:child_process"; import { createRequire } from "node:module";
const P = join(import.meta.dirname, ".."), D = join(P, "../.."), W = join(P, "work"), agents = join(D, "main/bench/agents");
const playwright = join(execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim(), "playwright");
const ts = createRequire(join(D, "main/package.json"))("typescript"), file = join(W, "types.json"), truth = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
const names = JSON.parse(readFileSync(join(P, "../base-jods/yard.json"), "utf8")).alias, paths = Object.fromEntries(Object.entries(names).map(([k, v]) => [k, [join(D, "main/dist", v.split("/").pop().replace(/\.js$/, ".d.ts"))]]));
const cache = new Map();
const types = (src) => {
  const options = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"], skipLibCheck: true, types: [], paths, noUnusedLocals: true, noUnusedParameters: true };
  const host = ts.createCompilerHost(options), get = host.getSourceFile;
  host.getSourceFile = (f, ...a) => { if (!f.includes("/dist/") && !f.includes("typescript")) return get(f, ...a); if (!cache.has(f)) cache.set(f, get(f, ...a)); return cache.get(f); };
  const program = ts.createProgram([join(src, "main.ts")], options, host);
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, " ").slice(0, 160));
};
for (const row of JSON.parse(readFileSync(join(W, "sets.json"), "utf8"))) if (["mine", "mutants"].includes(row.set) || row.id.startsWith("base-jods")) { truth[row.id] = types(row.src); if (truth[row.id].length) console.log(row.id, row.what, "::", truth[row.id][0]); }
writeFileSync(file, JSON.stringify(truth, null, 1));
