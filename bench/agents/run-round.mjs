// Builds the apps of a round one after the other, in the order that rounds/<number>.json has, and scores them.
//   export AGENT_BENCH_DIR=<work>                             a new folder for each round, and one more for --hint
//   node bench/agents/setup.mjs --round 2 <jods.tgz>
//   node bench/agents/run-round.mjs 2 --model <model>         builds all that are not built yet. Can be started again
//   node bench/agents/run-round.mjs 2 --score                 when all have ended
//   ... --hint                                                the small part with another model
//   ... --again <id> --reason "network"                       does one run again that failed from outside
// It shows how many have ended and what went wrong, but no tokens and no tests.
import { spawn, spawnSync } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, rmSync, statfsSync, symlinkSync } from "node:fs";
import { loadavg } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { cache, here, readJson, readLedger, readRound, work, writeJson } from "./lib.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    model: { type: "string" }, hint: { type: "boolean" }, score: { type: "boolean" },
    again: { type: "string" }, reason: { type: "string" },
  },
});
const stop = (text) => (console.error(text), process.exit(1));
const plan = readRound(positionals[0]);
if (plan.tasks.length !== 4 || !plan.packed.sha256) stop("The plan has no tasks or no packed file yet. Write them down and push them first.");

// What happened, next to the results. The plan in the repository stays as it is.
const file = join(work, "round.json");
const [without, changed] = plan.versions;
const runs = existsSync(file)
  ? readJson(file)
  : plan[values.hint ? "hint" : "main"].flatMap((block) => block.split(" ")).map((name) => {
      const [arm, task] = name.split("-");
      return { version: arm === "after" ? changed : without, task: plan.tasks[task - 1] };
    });
const save = () => writeJson(file, runs);
const env = { ...process.env, AGENT_BENCH_DIR: work };
delete env.AGENT_BENCH_RUN;
const script = (name, args) => {
  const done = spawnSync("node", [join(here, name), ...args], { env, encoding: "utf8" });
  if (done.status) throw new Error(done.stderr);
  return done;
};

async function build(run) {
  while (statfsSync(work).bavail * statfsSync(work).bsize < 3e9) await wait(60_000); // less than 3 GB free
  run.id = script("new-run.mjs", [run.version, run.task]).stderr.match(/^run (\w+):/)[1];
  run.started = new Date().toISOString();
  save();
  const { folder } = readLedger().find(({ id }) => id === run.id);
  const [out, err] = ["jsonl", "err"].map((end) => openSync(join(work, `${run.id}.${end}`), "w"));
  // The builder does not get the variables that name our folders.
  const blind = Object.fromEntries(
    Object.entries(env).filter(([key]) => !/^(AGENT_BENCH_|CLAUDE_EFFORT$|CLAUDE_.*ADDITIONAL_DIRECTORIES|TMPDIR$|PWD$|OLDPWD$)/.test(key))
  );
  const child = spawn("claude", [
    "-p", readFileSync(join(work, `prompt-${run.id}.txt`), "utf8").trimEnd(),
    "--model", values.model, "--effort", plan.effort,
    "--safe-mode", "--strict-mcp-config", "--no-session-persistence",
    "--tools", "Bash,Read,Write,Edit,Glob,Grep", "--permission-mode", "dontAsk",
    "--allowedTools", "Read,Write,Edit,Glob,Grep,Bash(npm run *)",
    "--verbose", "--output-format", "stream-json",
  ], { cwd: folder, env: blind, stdio: ["ignore", out, err] });
  const limit = setTimeout(() => ((run.timeLimit = true), child.kill()), plan.minutes * 60_000);
  run.exit = await new Promise((done) => child.on("close", done).on("error", (error) => done(String(error))));
  clearTimeout(limit);
  [out, err].forEach((fd) => closeSync(fd));
  run.ended = new Date().toISOString();
  const last = readFileSync(join(work, `${run.id}.jsonl`), "utf8").split("\n").filter((line) => line.startsWith('{"type":"result"')).pop();
  const end = last && JSON.parse(last);
  run.end = end ? (end.is_error ? `error: ${end.subtype}` : end.subtype) : "no result";
  run.models = Object.keys(end?.modelUsage ?? {});
  // Scoring needs the packages, but not a copy for each app. A folder that the builder changed is kept.
  const [given, modules] = [join(cache, run.version, "node_modules"), join(folder, "node_modules")];
  if (spawnSync("diff", ["-rq", "--no-dereference", given, modules]).status) run.modulesChanged = true;
  else rmSync(modules, { recursive: true }), symlinkSync(given, modules);
  save();
  const ended = runs.filter((each) => each.end && !each.failed);
  console.log(`${ended.length} of ${runs.filter((each) => !each.failed).length}: ${run.id} ${run.version} ${run.task}, exit ${run.exit}, ${run.end}`);
}

if (values.again) {
  const run = runs.find(({ id }) => id === values.again);
  if (!run || !values.reason) stop("Give the id of a run and the reason.");
  run.failed = values.reason;
  runs.splice(runs.indexOf(run) + 1, 0, { version: run.version, task: run.task, again: run.id });
  save();
} else if (values.score) {
  for (const run of runs) {
    if (!run.end || run.failed || run.scored) continue;
    while (loadavg()[0] > plan.scoreBelowLoad) await wait(15_000);
    script("score.mjs", [run.id, "--transcript", join(work, `${run.id}.jsonl`)]);
    run.scored = true;
    save();
    console.log(`${runs.filter((each) => each.scored).length} scored`);
  }
  const outside = readLedger().filter(({ result }) => result?.outside.length);
  console.log(outside.length ? "\nPaths outside of the own folder. Look at each:" : "\nNo builder has named a path outside of its folder");
  for (const { id, version, result } of outside) console.log(`${id} ${version}:`, ...result.outside);
} else {
  if (!values.model) stop("Give --model.");
  const queue = runs.filter((run) => !run.id);
  save();
  await Promise.all(Array.from({ length: plan.atATime }, async () => { while (queue.length) await build(queue.shift()); }));
}
