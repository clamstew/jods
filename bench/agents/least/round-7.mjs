// The tables of ROUND-7.md to ROUND-9.md: AGENT_BENCH_DIR=<folder> node bench/agents/least/round-7.mjs [--save runs-7.json]
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { readJson, tasks, work } from "../lib.mjs";
import { count, sources } from "./count.mjs";
import { random } from "./summary.mjs";

const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
const at = (x, p) => x.toSorted((a, b) => a - b)[Math.floor(p * (x.length - 1))];
const runs = readJson(join(work, "runs.json")).filter((run) => run.result).map(({ id, version, task, result: r }) => {
  const code = count(sources(join(work, "results", id, "app")));
  return { id, version, task, passed: r.passed, total: r.total, allTokens: r.tokens, outputTokens: r.outputTokens, turns: r.turns, seconds: r.seconds, lines: code.lines, tokens: code.tokens, gzip: r.jsGzip };
});
const versions = [...new Set(runs.map((run) => run.version))].sort();
const keys = ["allTokens", "outputTokens", "turns", "seconds", "lines", "tokens", "gzip"];
const cell = (version, task, key) => runs.filter((run) => run.version === version && run.task === task).map((run) => run[key]);
const used = tasks.filter((task) => versions.every((version) => cell(version, task, "lines").length));
/** The average over the tasks, so that a long task does not count more. */
const average = (version, key, draw = (x) => x) => mean(used.map((task) => mean(draw(cell(version, task, key)))));
console.log(["version", "runs", "tests", ...keys].join("\t"));
for (const version of versions) {
  const own = runs.filter((run) => run.version === version), sum = (key) => own.reduce((n, run) => n + run[key], 0);
  console.log([version, own.length, `${sum("passed")}/${sum("total")}`, ...keys.map((key) => Math.round(average(version, key)))].join("\t"));
  for (const task of used) console.log([`  ${task}`, "", "", ...keys.map((key) => Math.round(mean(cell(version, task, key))))].join("\t"));
}
const next = random(7), draw = (x) => x.map(() => x[Math.floor(next() * x.length)]);
for (const a of versions) for (const b of versions) if (a < b) for (const key of ["allTokens", "outputTokens", "lines", "tokens"]) {
  const many = Array.from({ length: 10_000 }, () => average(a, key, draw) / average(b, key, draw));
  console.log(`${a} / ${b}, ${key}: ${(average(a, key) / average(b, key)).toFixed(2)} (90%: ${at(many, 0.05).toFixed(2)} to ${at(many, 0.95).toFixed(2)})`);
}
const name = process.argv[process.argv.indexOf("--save") + 1];
if (process.argv.includes("--save")) writeFileSync(join(import.meta.dirname, name || "runs-7.json"), `[\n${runs.map((run) => `  ${JSON.stringify(run)}`).join(",\n")}\n]\n`);
