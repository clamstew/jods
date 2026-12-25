// The review test, step by step. See README.md.
//   node bench/review/review.mjs plan      the order of the reviews, once
//   node bench/review/review.mjs try <task> <folder with the code of an app that is not in the test>
//   node bench/review/review.mjs run       the reviews that are still to do, three at a time
//   node bench/review/review.mjs match     a judge without the code: which points are planted bugs?
//   node bench/review/review.mjs truth     a judge with the code: are the other points real or wrong?
//   node bench/review/review.mjs summary   the tables
// REVIEW_MODEL and JUDGE_MODEL name the models, REVIEW_FOLDERS an empty folder with nothing else around it.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { measureSource } from "../agents/check.mjs";
import { here as agents, readJson, work, writeJson } from "../agents/lib.mjs";
import { bugs } from "./bugs.mjs";
import { apps, here, place, versions } from "./lib.mjs";

const AT_ONCE = 3;
const MINUTES = 15;
const file = join(here, "runs.json");
const transcripts = join(work, "transcripts");
const data = existsSync(file) ? readJson(file) : { reviews: [], discarded: [], truth: [] };
const save = () => writeJson(file, data);

/** Random numbers that are the same each time. */
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(list, next) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Five blocks. Each has every app once. One of the five reviews of an app gets it without a bug.
function plan() {
  if (data.reviews.length) throw new Error("There is a plan already.");
  const next = random(20261225);
  const without = Object.fromEntries(apps.map(({ name }) => [name, Math.floor(next() * 5)]));
  for (let block = 0; block < 5; block++) {
    for (const { name } of shuffle([...apps], next)) data.reviews.push({ nr: data.reviews.length + 1, app: name, planted: without[name] !== block });
  }
  save();
}

/** Starts one agent and gives back its transcript. */
async function agent(prompt, { cwd, model, tools, out }) {
  const env = { ...process.env };
  // The agent does not get the variables that name our folders.
  for (const key of ["AGENT_BENCH_DIR", "AGENT_BENCH_RUN", "REVIEW_FOLDERS", "REVIEW_MODEL", "JUDGE_MODEL", "CLAUDE_EFFORT", "CLAUDE_ADDITIONAL_DIRECTORIES", "CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD", "TMPDIR", "PWD", "OLDPWD"]) delete env[key];
  const args = ["-p", prompt, "--model", model, "--effort", "medium", "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--tools", tools, "--permission-mode", "dontAsk", ...(tools ? ["--allowedTools", tools] : []), "--verbose", "--output-format", "stream-json"];
  const child = spawn("claude", args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  let errors = "";
  child.stdout.on("data", (part) => (text += part));
  child.stderr.on("data", (part) => (errors += part));
  let late = false;
  const limit = setTimeout(() => ((late = true), child.kill()), MINUTES * 60_000);
  await new Promise((done) => child.on("close", done));
  clearTimeout(limit);
  mkdirSync(transcripts, { recursive: true });
  writeFileSync(join(transcripts, out), text);
  const lines = text.split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
  const end = lines.findLast((line) => line.type === "result");
  return { lines, end, failed: late ? "time limit" : !end || end.is_error ? `no answer: ${(end?.result ?? errors).slice(0, 300)}` : null };
}

async function each(list, work) {
  const queue = [...list];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (queue.length) await work(queue.shift());
  }));
}

const appOf = (name) => apps.find((app) => app.name === name);
const known = (name) => bugs[appOf(name).task];
const newFolder = () => {
  mkdirSync(process.env.REVIEW_FOLDERS, { recursive: true });
  // A parent of its own, so that "../" shows no other app.
  return mkdtempSync(join(mkdtempSync(join(process.env.REVIEW_FOLDERS, "/")), "app-"));
};

/** Only the code and the task. */
function placeForReading(folder, name, planted) {
  place(folder, appOf(name), planted ? Object.keys(known(name)) : []);
  for (const other of ["node_modules", "package.json", "tsconfig.json", "vite.config.ts", "index.html", "src/style.css"]) {
    rmSync(join(folder, other), { recursive: true, force: true });
  }
}

const textOf = (content) => (typeof content === "string" ? content : (content ?? []).map((part) => part.text ?? "").join("\n"));

function measure({ lines, end }, folder) {
  const { input_tokens, cache_creation_input_tokens = 0, cache_read_input_tokens = 0, output_tokens } = end.usage;
  const parts = (type) => lines.filter((line) => line.type === type).flatMap((line) => (Array.isArray(line.message.content) ? line.message.content : []));
  const calls = parts("assistant").filter((part) => part.type === "tool_use");
  const results = new Map(parts("user").filter((part) => part.type === "tool_result").map((part) => [part.tool_use_id, textOf(part.content)]));
  const read = calls.filter(({ name }) => name === "Read").map(({ id, input }) => ({ code: input.file_path?.includes("/src/"), lines: (results.get(id) ?? "").split("\n").filter((line) => /^\s*\d+(\t|→)/.test(line)).length }));
  const outside = calls.flatMap(({ input }) => [input.file_path, input.path]).filter((path) => path?.startsWith("/") && !path.startsWith(folder));
  return {
    inputTokens: input_tokens + cache_creation_input_tokens + cache_read_input_tokens,
    outputTokens: output_tokens,
    dollars: end.total_cost_usd,
    seconds: Math.round(end.duration_ms / 1000),
    turns: end.num_turns,
    codeLinesRead: read.filter(({ code }) => code).reduce((sum, { lines }) => sum + lines, 0),
    outside: outside.length,
  };
}

async function run() {
  await each(data.reviews.filter((review) => !review.answer && !review.failed), async (review) => {
    const folder = newFolder();
    placeForReading(folder, review.app, review.planted);
    const { codeLines, codeTokens } = measureSource(folder);
    const prompt = readFileSync(join(agents, "review/prompt.md"), "utf8").replaceAll("{folder}", folder).trimEnd();
    const result = await agent(prompt, { cwd: folder, model: process.env.REVIEW_MODEL, tools: "Read,Glob,Grep", out: `review-${review.nr}.jsonl` });
    if (result.failed) {
      // Only a failure of the machine, the network or the service. It is kept here, and done again with the next "run".
      data.discarded.push({ nr: review.nr, app: review.app, reason: result.failed });
      if (result.failed === "time limit") review.failed = result.failed; // counts as it is: nothing found
    } else Object.assign(review, { codeLines, codeTokens, ...measure(result, folder), answer: result.end.result.replaceAll(folder + "/", "") });
    save();
    console.log(review.nr, review.app, result.failed ?? "done");
    rmSync(join(folder, ".."), { recursive: true, force: true });
  });
}

/** Takes away what tells the library, as far as words can. */
const hide = (text) =>
  text
    .replace(/\b(\w+)\.tsx?\b/g, "$1")
    .replace(/@preact\/signals|\b(jods|preact|react|JodsElement|lit-html|signals?|computed|proxy|proxies|StrictMode|strict mode|JSX|hooks?|reducers?|dispatch(es|ed)?|stores?|web components?|custom elements?|on(dis)?connect|connectedCallback|persist|(un)?mount(s|ed|ing)?|effects?|stale closures?|closures?|use(State|Effect|Reducer|Ref|Memo|Callback|Signal)|set[A-Z]\w*|(on|@)(Click|Input|Change|Submit|Blur|click|input|change|submit)|html`|splice|\w+\.value)\b/gi, "[name]");

const list = (of) => Object.entries(of).map(([id, { text }]) => `- ${id}: ${text}`).join("\n");
const json = (text) => JSON.parse(text.match(/\{[\s\S]*\}/)[0]);

async function match() {
  const empty = newFolder();
  await each(data.reviews.filter((review) => review.answer && !review.points), async (review) => {
    const prompt = readFileSync(join(here, "prompt-match.md"), "utf8").replace("{bugs}", () => list(known(review.app))).replace("{answer}", () => hide(review.answer));
    const { end, failed } = await agent(prompt, { cwd: empty, model: process.env.JUDGE_MODEL, tools: "", out: `match-${review.nr}.jsonl` });
    try {
      if (failed) throw new Error(failed);
      const { points } = json(end.result);
      const wrongId = points.find(({ bug }) => bug !== null && !(bug in known(review.app)));
      if (wrongId) throw new Error(`no such bug: ${wrongId.bug}`);
      review.points = points;
      save();
      console.log(review.nr, points.length, points.map(({ bug }) => bug).filter(Boolean).join(", "));
    } catch (error) {
      console.log(review.nr, "again:", error.message); // the next "match" asks again
    }
  });
}

// One judge for all points about one app, with and without bugs apart.
async function truth() {
  const groups = apps.flatMap(({ name }) => [true, false].map((planted) => ({ app: name, planted })));
  await each(groups.filter((group) => !data.truth.some((done) => done.app === group.app && done.planted === group.planted)), async ({ app, planted }) => {
    // Without bugs, a point that "finds" a planted one is checked like any other.
    const points = data.reviews
      .filter((review) => review.app === app && review.planted === planted)
      .flatMap(({ nr, points = [] }) => points.map((point, at) => ({ nr, at, ...point })))
      .filter(({ bug }) => !planted || bug === null);
    if (points.length) {
      const folder = newFolder();
      placeForReading(folder, app, planted);
      const prompt = readFileSync(join(here, "prompt-truth.md"), "utf8")
        .replaceAll("{folder}", folder)
        .replace("{bugs}", () => (planted ? list(known(app)) : "None."))
        .replace("{points}", () => points.map(({ text }, i) => `${i + 1}. ${text}`).join("\n"));
      const { end, failed } = await agent(prompt, { cwd: folder, model: process.env.JUDGE_MODEL, tools: "Read,Glob,Grep", out: `truth-${app}-${planted}.jsonl` });
      try {
        if (failed) throw new Error(failed);
        const { verdicts } = json(end.result);
        for (const [i, { nr, at }] of points.entries()) {
          const { verdict, why } = verdicts.find(({ point }) => point === i + 1);
          if (!["real", "wrong", "known"].includes(verdict)) throw new Error(`no such word: ${verdict}`);
          Object.assign(data.reviews.find((review) => review.nr === nr).points[at], { verdict, why: why.replaceAll(folder + "/", "") });
        }
      } catch (error) {
        return console.log(app, planted, "again:", error.message);
      }
    }
    data.truth.push({ app, planted, points: points.length });
    save();
    console.log(app, planted, points.length);
  });
}

const mean = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
const found = (review) => new Set((review.points ?? []).map(({ bug }) => bug).filter(Boolean)).size;
const verdicts = (review, word) => (review.points ?? []).filter(({ verdict }) => verdict === word).length;
const measures = {
  foundPercent: (all) => (100 * mean(all.filter(({ planted }) => planted).map(found))) / 3,
  falseAlarms: (all) => mean(all.map((review) => verdicts(review, "wrong"))),
  otherRealBugs: (all) => mean(all.map((review) => verdicts(review, "real"))),
  inputTokens: (all) => mean(all.filter(({ answer }) => answer).map((review) => review.inputTokens)),
  outputTokens: (all) => mean(all.filter(({ answer }) => answer).map((review) => review.outputTokens)),
  cents: (all) => mean(all.filter(({ answer }) => answer).map((review) => 100 * review.dollars)),
  seconds: (all) => mean(all.filter(({ answer }) => answer).map((review) => review.seconds)),
  turns: (all) => mean(all.filter(({ answer }) => answer).map((review) => review.turns)),
  codeLinesRead: (all) => mean(all.filter(({ answer }) => answer).map((review) => review.codeLinesRead)),
  codeLines: (all) => mean(all.filter(({ answer }) => answer).map((review) => review.codeLines)),
  codeTokens: (all) => mean(all.filter(({ answer }) => answer).map((review) => review.codeTokens)),
};

function summary() {
  const done = data.reviews.filter((review) => review.points || review.failed);
  const of = (version, more = () => true) => done.filter((review) => appOf(review.app).version === version && more(review));
  const table = (get, rows = versions) => console.table(Object.fromEntries(rows.map((row) => [row, Object.fromEntries(Object.entries(measures).map(([name, count]) => [name, Number(count(get(row)).toFixed(2))]))])));
  table((version) => of(version));
  console.log("Reviews without a planted bug:");
  console.table(Object.fromEntries(versions.map((version) => [version, { reviews: of(version, (r) => !r.planted).length, falseAlarms: mean(of(version, (r) => !r.planted).map((r) => verdicts(r, "wrong"))) }])));
  console.log("Each app:");
  table((name) => done.filter(({ app }) => app === name), apps.map(({ name }) => name));
  console.log("Found, of 8 for each bug:");
  console.table(Object.fromEntries(Object.entries(bugs).flatMap(([task, all]) => Object.keys(all).map((id) => [id, Object.fromEntries(versions.map((version) => [version, of(version, (r) => r.planted && appOf(r.app).task === task && r.points?.some(({ bug }) => bug === id)).length]))]))));

  // 90% range: draws the two apps of a task again, then the reviews of each app, 10,000 times.
  const next = random(1);
  const any = (all) => all[Math.floor(next() * all.length)];
  const draw = (version) =>
    ["orders", "timers"].flatMap((task) => {
      const names = apps.filter((app) => app.version === version && app.task === task).map(({ name }) => name);
      return names.flatMap(() => {
        const name = any(names);
        return [true, false].flatMap((planted) => {
          const same = done.filter((review) => review.app === name && review.planted === planted);
          return same.map(() => any(same));
        });
      });
    });
  const points = (a, b) => a - b;
  const saved = (a, b) => 100 * (1 - a / b);
  let holds = true;
  let chance = false;
  for (const other of versions.slice(1)) {
    const draws = Array.from({ length: 10_000 }, () => [draw("jods"), draw(other)]);
    const compare = (name, how) => {
      const value = how(measures[name](of("jods")), measures[name](of(other)));
      const sorted = draws.map(([a, b]) => how(measures[name](a), measures[name](b))).sort((a, b) => a - b);
      console.log(`jods and ${other}, ${name}: ${value.toFixed(1)} (90% range ${sorted[500].toFixed(1)} to ${sorted[9499].toFixed(1)})`);
      return { value, sure: sorted[500] > 0 };
    };
    const more = compare("foundPercent", points);
    const alarms = compare("falseAlarms", points);
    const fewer = compare("inputTokens", saved);
    for (const name of ["outputTokens", "cents", "codeLinesRead", "codeTokens"]) compare(name, saved);
    const lines = [more.value >= -5, alarms.value <= 0.5, more.value >= 10 || fewer.value >= 10];
    // What decided line 3 must not be possible with no difference at all.
    chance ||= ![more, fewer].some(({ value, sure }) => value >= 10 && sure);
    console.log(`  not more than 5 points fewer bugs: ${lines[0]}, at most half a false alarm more: ${lines[1]}, 10 points more bugs or 10% fewer tokens: ${lines[2]}`);
    holds &&= lines.every(Boolean);
  }
  console.log(done.length < data.reviews.length ? "\nNo verdict yet" : holds ? (chance ? "\nAll lines passed, but it may be chance" : "\nThe hypothesis held") : "\nThe hypothesis did not hold");
}

/** Tries one review with the code of an app that is not in the test. Nothing of it is kept. */
async function tryOut() {
  const folder = newFolder();
  cpSync(join(agents, "tasks", process.argv[3], "TASK.md"), join(folder, "TASK.md"));
  cpSync(process.argv[4], join(folder, "src"), { recursive: true });
  const prompt = readFileSync(join(agents, "review/prompt.md"), "utf8").replaceAll("{folder}", folder).trimEnd();
  const result = await agent(prompt, { cwd: folder, model: process.env.REVIEW_MODEL, tools: "Read,Glob,Grep", out: "try.jsonl" });
  if (result.failed) return console.log(result.failed);
  console.log(measure(result, folder), hide(result.end.result));
}

const steps = { plan, try: tryOut, run, match, truth, summary };
if (!steps[process.argv[2]]) console.error(`Use one of ${Object.keys(steps).join(", ")}`);
else await steps[process.argv[2]]();
