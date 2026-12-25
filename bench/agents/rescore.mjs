// Scores the kept apps of a round again, after a test was corrected. It only reads the folder of the round.
//   node bench/agents/rescore.mjs <folder of the round> <file for the results> packing orders
// The results have the number from the round and the new one. Apps that are in the file already are not scored again.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

const [from, file, ...wanted] = process.argv.slice(2);
const round = resolve(from);
process.env.AGENT_BENCH_DIR = round; // for the packages of the round
const { check } = await import("./check.mjs");

const failed = (tests) => tests.filter((test) => !test.passed).map((test) => test.name);
const done = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
for (const { id, version, task, kind, result } of JSON.parse(readFileSync(join(round, "runs.json"), "utf8"))) {
  if (!result || kind !== "task" || !wanted.includes(task) || done.some((run) => run.id === id)) continue;
  const folder = mkdtempSync(join(tmpdir(), "again-"));
  try {
    cpSync(join(round, "results", id, "app"), folder, { recursive: true });
    cpSync(join(round, "cache", version, "node_modules"), join(folder, "node_modules"), { recursive: true, verbatimSymlinks: true });
    const again = check(folder, version, [task]);
    const [old, now] = [failed(result.tests), failed(again.tests)];
    done.push({
      round: basename(round), id, version, task, before: result.passed, after: again.passed, total: again.total,
      nowPassed: old.filter((name) => !now.includes(name)), nowFailed: now.filter((name) => !old.includes(name)),
      stillFailed: now.filter((name) => old.includes(name)), secondTry: again.secondTry,
    });
    writeFileSync(file, `[\n${done.map((run) => "  " + JSON.stringify(run)).join(",\n")}\n]\n`);
    console.log(`${version} ${task} ${id}: ${result.passed} before, ${again.passed} of ${again.total} now`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
