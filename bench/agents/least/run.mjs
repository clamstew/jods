// Starts the builders of this round, three at a time, in the order of round.json. It never starts one twice.
//   AGENT_BENCH_DIR=<folder> node bench/agents/least/run.mjs --model <model> --effort <effort>
//   AGENT_BENCH_DIR=<folder> node bench/agents/least/run.mjs --score     afterwards, on a quiet machine
//   --plan <file>   another round.json than the one in this folder
//   node bench/agents/least/run.mjs --order                             writes round.json, once, before the first run
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { random } from "./summary.mjs";
import { here, readJson, tasks, work, writeJson } from "../lib.mjs";

const { values } = parseArgs({
  options: { model: { type: "string" }, effort: { type: "string" }, score: { type: "boolean" }, order: { type: "boolean" }, plan: { type: "string" } },
});
const plan = values.plan ?? join(import.meta.dirname, "round.json");

if (values.order) {
  if (existsSync(plan)) throw new Error("The order is fixed already");
  const next = random(484);
  const blocks = [["svelte", "vue"], ["angular"], ["solid"]].map((versions) => {
    const runs = [1, 2, 3, 4].flatMap(() => versions.flatMap((version) => tasks.map((task) => ({ version, task }))));
    for (let i = runs.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [runs[i], runs[j]] = [runs[j], runs[i]];
    }
    return runs;
  });
  writeJson(plan, blocks.flat());
  process.exit();
}

const file = join(work, "round.json"); // what has happened so far
const round = existsSync(file) ? readJson(file) : { model: values.model, effort: values.effort, runs: readJson(plan) };
const save = () => writeFileSync(file, JSON.stringify(round, null, 2) + "\n");
const env = { ...process.env, AGENT_BENCH_DIR: work };

if (values.score) {
  for (const run of round.runs) {
    if (run.exit === undefined || run.scored) continue;
    const done = spawnSync("node", [join(here, "score.mjs"), run.id, "--transcript", join(work, `${run.id}.jsonl`)], { env, encoding: "utf8" });
    run.scored = done.status === 0;
    save();
    console.log(run.id, done.stdout, done.stderr);
  }
  process.exit();
}

if (!round.model || !round.effort) throw new Error("Give a model and an effort");
const apps = "/srv/apps"; // nothing of ours is above it
// The builder gets no variable that names our folders.
const blind = Object.fromEntries(Object.entries(process.env).filter(([, value]) => !/jods|scratchpad|agent-bench/.test(value)));
for (const key of [
  "AGENT_BENCH_DIR", "AGENT_BENCH_RUN", "CLAUDE_EFFORT", "CLAUDE_ADDITIONAL_DIRECTORIES",
  "CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD", "TMPDIR", "PWD", "OLDPWD",
]) delete blind[key];

async function build(run) {
  // A parent of its own, so that "../" shows no other app.
  mkdirSync(apps, { recursive: true });
  const parent = mkdtempSync(`${apps}/`);
  const made = spawnSync("node", [join(here, "new-run.mjs"), run.version, run.task], { env: { ...env, TMPDIR: parent }, encoding: "utf8" });
  if (made.status) throw new Error(made.stderr);
  run.id = made.stderr.match(/^run (\w+):/)[1];
  run.started = new Date().toISOString();
  save();
  const out = openSync(join(work, `${run.id}.jsonl`), "w");
  const err = openSync(join(work, `${run.id}.err`), "w");
  const prompt = readFileSync(join(work, `prompt-${run.id}.txt`), "utf8").trimEnd();
  const args = [
    "-p", prompt, "--model", round.model, "--effort", round.effort,
    "--safe-mode", "--strict-mcp-config", "--no-session-persistence",
    "--tools", "Bash,Read,Write,Edit,Glob,Grep", "--permission-mode", "dontAsk",
    "--allowedTools", "Read,Write,Edit,Glob,Grep,Bash(npm run *)",
    "--verbose", "--output-format", "stream-json",
  ];
  const child = spawn("claude", args, { cwd: `${parent}/app-${run.id}`, env: blind, stdio: ["ignore", out, err] });
  const limit = setTimeout(() => ((run.timeLimit = true), child.kill()), 40 * 60_000);
  run.exit = await new Promise((done) => child.on("close", (code) => done(code)));
  clearTimeout(limit);
  run.ended = new Date().toISOString();
  save();
  closeSync(out);
  closeSync(err);
  console.log(`${run.ended} ${run.id} ${run.version} ${run.task}: exit ${run.exit}`);
}

const queue = round.runs.filter((run) => !run.id);
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await build(queue.shift()); }));
