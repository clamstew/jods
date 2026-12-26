// The correct apps of the repository: can the plugin leave out the parser and the Proxy, and what do the checks say?
import { compile } from "./plugin/index.mjs"; import { existsSync, readdirSync } from "node:fs"; import { join } from "node:path"; import { root } from "./plugin/templates.mjs";
export const corpus = [...["counter", "packing", "orders", "timers", "rows"].map((a) => join(import.meta.dirname, "apps", a)), ...["jods", "jods-both"].flatMap((v) => readdirSync(join(root, "bench/agents/solutions", v)).map((a) => join(root, "bench/agents/solutions", v, a)))]
  .map((d) => ["main.ts", "main.js"].map((f) => join(d, f)).find(existsSync)).filter(Boolean);
if (process.argv[1].endsWith("corpus.mjs")) {
  let n = 0, plain = 0, parsed = 0, false_ = 0;
  for (const f of corpus) {
    const r = compile([f], { check: "warn" }); n++; plain += r.plain; parsed += r.compiled; false_ += r.problems.length;
    console.log(f.split("/").slice(-3, -1).join("/").padEnd(26), r.compiled ? "templates" : "-        ", r.plain ? "plain" : "Proxy", r.notes.map((n) => `${n.text} (${n.at?.file.split("/").pop()}:${n.at?.line})`).join("; "));
    for (const p of r.problems) console.log("     ", `${p.at.file.split("/").pop()}:${p.at.line}`, p.rule, p.text);
  }
  console.log({ apps: n, parsed, plain, "false alarms or real finds": false_ });
}
