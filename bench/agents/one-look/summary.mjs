// The eight runs of README.md, and what we say.
//   AGENT_BENCH_DIR=<folder> node bench/agents/one-look/summary.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lookVersions, newTasks, readLedger, work } from "../lib.mjs";

/** Answers of the model, and those that look into the package before the first file is written. */
function rounds({ id }) {
  const answers = new Map();
  for (const line of readFileSync(join(work, "results", id, "transcript.jsonl"), "utf8").split("\n")) {
    if (!line.startsWith("{")) continue;
    const { type, message } = JSON.parse(line);
    if (type !== "assistant") continue;
    const calls = message.content.filter((part) => part.type === "tool_use");
    answers.set(message.id, [...(answers.get(message.id) ?? []), ...calls]);
  }
  const all = [...answers.values()];
  const wrote = all.findIndex((calls) => calls.some(({ name }) => name === "Write" || name === "Edit"));
  const before = wrote < 0 ? all : all.slice(0, wrote);
  const looks = before.filter((calls) => calls.some(({ input }) => /node_modules|jods|\bdist\b/.test(JSON.stringify(input))));
  return { rounds: all.length, looks: looks.length };
}

const runs = readLedger().filter((run) => run.result).map((run) => ({ ...run, ...rounds(run) }));
const sum = (list, value) => list.reduce((total, run) => total + value(run), 0);
console.log("| Task | Version | Looks into the package | Rounds | All tokens | Tests |\n| --- | --- | ---: | ---: | ---: | ---: |");
for (const { task, version, looks, rounds, result } of runs.toSorted((a, b) => (a.task + a.version).localeCompare(b.task + b.version)))
  console.log(`| ${task} | ${version} | ${looks} | ${rounds} | ${result.tokens} | ${result.passed}/${result.total} |`);

const [many, one] = lookVersions.map((version) => runs.filter((run) => run.version === version));
if (![many, one].every((list) => list.length === 4 && newTasks.every((task) => list.some((run) => run.task === task)))) {
  console.log("\nNo verdict yet. It needs one scored run of each task and version.");
} else {
  const fewer = (sum(many, (run) => run.looks) - sum(one, (run) => run.looks)) / 4;
  const saved = 1 - sum(one, (run) => run.result.tokens) / sum(many, (run) => run.result.tokens);
  const lost = sum(many, (run) => run.result.passed) - sum(one, (run) => run.result.passed);
  console.log(`\n${fewer.toFixed(2)} fewer looks for each app, ${(100 * saved).toFixed(1)}% fewer tokens, ${lost} fewer tests passed`);
  if (fewer >= 1.5 && saved >= 0 && lost < 3) console.log("\nIT HELPS: agents find what they need in fewer rounds");
  else if (fewer <= 0.5) console.log("\nIT DOES NOT HELP");
  else console.log("\nNOT SHOWN");
}
