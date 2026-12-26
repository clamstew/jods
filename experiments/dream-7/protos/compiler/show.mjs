// show.mjs <file> [json options]: what the plugin writes
import { compile } from "./plugin/index.mjs"; import { resolve } from "node:path";
const r = compile([resolve(process.argv[2])], JSON.parse(process.argv[3] || "{}"));
for (const [f, s] of r.out) console.log("// " + f + "\n" + s.toString());
console.log({ ...r.has, deps: r.has.deps, plain: r.plain, compiled: r.compiled }, r.notes, r.problems.map((p) => `${p.at.file.split("/").pop()}:${p.at.line}:${p.at.column} ${p.rule}: ${p.text}`));
