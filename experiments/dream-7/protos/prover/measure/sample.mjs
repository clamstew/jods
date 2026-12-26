// The sample of bench/agents/broken.mjs: what did the check find that the correct version of the app does not have? node measure/sample.mjs [again]
import { readFileSync } from "node:fs"; import { join } from "node:path";
const W = join(import.meta.dirname, "../work"), J = (f) => { try { return JSON.parse(readFileSync(join(W, f + ".json"), "utf8")); } catch { return {}; } };
const sets = J("sets"), sols = { ...J("solsA"), ...J("solsB") }, first = { ...J("theirsA"), ...J("theirsB") }, second = J("theirsC"), again = process.argv[2] === "again", out = [];
for (const id of (readFileSync(join(W, "sample.a"), "utf8") + " " + readFileSync(join(W, "sample.b"), "utf8")).split(/\s+/)) {
  const s = sets.find((x) => x.id === id), sol = sols[`${s.lib}-${s.task}`], r = second[id] ?? first[id]; if (!r || !sol) { if (!again) out.push([id, "not run", s.what]); continue; }
  const known = new Set(sol.found.map((f) => f.id)), fresh = r.found.filter((f) => !known.has(f.id)); if (again) { if (!fresh.length && r.found.length && !second[id]) out.push(id); continue; }
  out.push([id, fresh.length ? "NEW" : "-", `${s.lib} ${s.task}: ${s.what}`, fresh.map((f) => f.rule + ": " + f.say.slice(0, 130)).join(" // "), "in the correct one too: " + [...known].join(", ")]);
}
console.log(again ? out.join(" ") : out.map((x) => x.join(" | ")).join("\n"));
