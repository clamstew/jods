// node scripts/trial/still-failing.mjs <results.json>: writes still-failing.md. The results: see vitest.config.mjs
import { readFileSync, writeFileSync } from "node:fs";
const all = JSON.parse(readFileSync(process.argv[2], "utf8")), bad = all.filter((t) => t.state === "fail" || t.state === "does not load"), files = Map.groupBy(bad, (t) => t.file);
const out = ["# Older tests that still fail on 7.0", "", `${bad.length} of ${all.length}. Each line: where the test is, its name, what it said. Issue: https://github.com/clamstew/jods/issues/689`, ""];
for (const file of [...files.keys()].sort()) {
  out.push(`## ${file}`, "");
  for (const [line, ts] of Map.groupBy(files.get(file), (t) => t.line)) out.push(`- ${line}${ts.length > 1 ? ` (${ts.length} times)` : ""}: ${ts[0].name.slice(0, 110)}. \`${(ts[0].message ?? "").replaceAll("|", "/").replaceAll("`", "'").slice(0, 110)}\``);
  out.push("");
}
writeFileSync(new URL("still-failing.md", import.meta.url), out.join("\n")); console.log(bad.length, "in", files.size, "files");
