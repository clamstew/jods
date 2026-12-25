// What builders looked up in the package of jods. Only counts, no verdict.
//   node bench/agents/lookups.mjs
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readJson, readLedger, roundFile, work } from "./lib.mjs";

// Nobody sees results half way, as in summary.mjs.
const { runs: planned = [], cutOff } = existsSync(roundFile) ? readJson(roundFile) : {};
const open = planned.filter((run) => !run.failed && !run.scored).length;
if (open && !cutOff) {
  console.log(`${open} of ${planned.filter((run) => !run.failed).length} runs are not scored yet. Results are shown when all are.`);
  process.exit(1);
}

const pages = {
  guide: "jods on one page",
  usage: "# jods for coding agents",
};
const textOf = ({ content }) => (typeof content === "string" ? content : (content ?? []).map((part) => part.text ?? "").join(""));

function lookups({ id }) {
  const lines = readFileSync(join(work, "results", id, "transcript.jsonl"), "utf8").split("\n").filter((line) => line.startsWith("{"));
  const calls = new Map();
  const rounds = new Set(); // answers of the model
  const opened = new Set(); // files of the package, each counted once
  const found = { guide: 0, usage: 0, readme: 0 }; // the round in which it was opened first
  let searches = 0;
  let code = 0; // looks into the compiled JavaScript
  let typeErrors = 0; // type checks that failed
  for (const line of lines) {
    const { type, message } = JSON.parse(line);
    if (type === "assistant") {
      rounds.add(message.id);
      for (const part of message.content) if (part.type === "tool_use") calls.set(part.id, { ...part, round: rounds.size });
    }
    if (type !== "user" || !Array.isArray(message.content)) continue;
    for (const part of message.content) {
      const call = part.type === "tool_result" && calls.get(part.tool_use_id);
      if (!call) continue;
      const text = textOf(part);
      if (call.name === "Bash" && text.includes("error TS")) typeErrors++;
      if (!["Read", "Grep", "Glob", "Bash"].includes(call.name) || (part.is_error && !text.includes("Exit code"))) continue;
      const asked = JSON.stringify(call.input);
      // After "cd", a command names files without the folder.
      if (!/node_modules|jods|dist/.test(asked)) continue;
      for (const [name, start] of Object.entries(pages)) if (text.includes(start)) found[name] ||= call.round;
      const files = call.name === "Grep" || call.name === "Glob" ? [] : asked.match(/[\w@.-]*(?:\/[\w@.-]+)*\.(?:d\.c?ts|c?js|md|json)\b/g) ?? [];
      if (call.name === "Grep" || /\b(?:grep|rg)\b/.test(call.input.command ?? "")) searches++;
      if (/\.c?js\b/.test(asked)) code++;
      for (const file of files) {
        const name = file.replace(/^.*node_modules\/jods\//, "").replace(/^.*?\bdist\//, "");
        if (/^\.|TASK|GUIDE|API|tsconfig|vite|package-lock/.test(name) || (name === "package.json" && !asked.includes("jods"))) continue;
        opened.add(name);
        if (name === "README.md") found.readme ||= call.round;
      }
    }
  }
  return { rounds: rounds.size, opened: opened.size, searches, code, typeErrors, ...found, names: [...opened] };
}

/** Does the app import jods at all? */
function uses({ id }) {
  const src = join(work, "results", id, "app/src");
  const files = existsSync(src) ? readdirSync(src, { recursive: true }).filter((file) => /\.tsx?$/.test(file)) : [];
  const code = files.map((file) => readFileSync(join(src, file), "utf8")).join("\n");
  return [...new Set([...code.matchAll(/from\s*["'](jods(?:\/[\w/-]+)?)["']/g)].map(([, entry]) => entry))].sort();
}

const runs = readLedger().filter((run) => run.result).map((run) => ({ ...run, ...lookups(run), uses: uses(run) }));
const keys = ["rounds", "opened", "searches", "code", "typeErrors", "guide", "usage", "readme"];
console.log(`| Version | Task | Tests | All tokens | Output tokens | Lines | ${keys.join(" | ")} | imports |`);
console.log(`| --- | --- | ---: | ---: | ---: | ---: |${keys.map(() => " ---: |").join("")} --- |`);
for (const run of runs.toSorted((a, b) => (a.version + a.task).localeCompare(b.version + b.task))) {
  const { passed, total, tokens, outputTokens, codeLines } = run.result;
  console.log(`| ${[run.version, run.task, `${passed}/${total}`, tokens, outputTokens, codeLines, ...keys.map((key) => run[key] || "-"), run.uses.join(", ") || "none"].join(" | ")} |`);
}
for (const version of new Set(runs.map((run) => run.version))) {
  const all = runs.filter((run) => run.version === version);
  const names = {};
  for (const run of all) for (const name of run.names) names[name] = (names[name] ?? 0) + 1;
  const sums = keys.slice(0, 5).map((key) => `${key} ${(all.reduce((sum, run) => sum + run[key], 0) / all.length).toFixed(1)}`);
  console.log(`\n${version}: ${all.length} runs, on average ${sums.join(", ")}`);
  console.log(`  opened by: ${Object.entries(names).sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} ${n}`).join(", ")}`);
}
