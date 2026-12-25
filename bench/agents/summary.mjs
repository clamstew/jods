// Puts all scored runs together and compares them with the pass line in README.md.
//   node bench/agents/summary.mjs
//   node bench/agents/summary.mjs --first   the small first round: 3 runs, no changes
//   node bench/agents/summary.mjs --short   jods against jods with the short form: 5 runs, no changes
//   node bench/agents/summary.mjs --page    jods 4.7.0 without and with AGENTS.d.ts: 6 runs, no changes
//   node bench/agents/summary.mjs --round 2        a round of #486, with the lines of rounds/2.json
//   node bench/agents/summary.mjs --round 2 --hint   the same with another model: 2 runs, no verdict
//   ... --corrected                         with the tests as corrected on 2026-12-25, from rescored.json
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  allVersions, here, pageVersions, readJson, readLedger, readRound, roundFile, tasks as firstTasks, versions,
} from "./lib.mjs";

const first = process.argv.includes("--first");
const short = process.argv.includes("--short");
const page = process.argv.includes("--page");
const round = process.argv.includes("--round") && readRound(Number(process.argv[process.argv.indexOf("--round") + 1]) || 1);
const hint = process.argv.includes("--hint");
const tasks = round ? round.tasks : firstTasks;
const onlyTasks = first || short || page || round;
let RUNS = round ? (hint ? round.hintRuns : round.runs) : first ? 3 : page ? 6 : 5; // for each version, task and kind
let scored = readLedger().filter((run) => run.result);
if (round?.main) {
  // Nobody sees results half way. In a round that was cut off, the complete pairs count.
  const { runs, cutOff } = existsSync(roundFile) ? readJson(roundFile) : { runs: [] };
  const wanted = runs.filter((run) => !run.failed);
  const done = wanted.filter((run) => run.scored);
  if (!done.length || (!cutOff && done.length < wanted.length)) {
    console.log(`${done.length} of ${wanted.length} runs are scored. Results are shown when all are.`);
    process.exit(1);
  }
  const paired = done.filter((run) => done.some((other) => other.line === run.line && other.task === run.task && other.version !== run.version));
  scored = scored.filter(({ id }) => paired.some((run) => run.id === id));
  if (cutOff) {
    if (!hint) RUNS = round.pairsAtLeast;
    console.log(`CUT OFF at ${cutOff.at}: ${cutOff.reason}. ${paired.length / 2} of ${wanted.length / 2} pairs are complete and count.\n`);
  }
}
if (process.argv.includes("--corrected")) {
  for (const { id, after, stillFailed, nowFailed } of readJson(join(here, "rescored.json"))) {
    const run = scored.find((run) => run.id === id);
    const missedRepaints = [...stillFailed, ...nowFailed].filter((name) => name.includes("[repaint]")).length;
    if (run) Object.assign(run.result, { passed: after, missedRepaints });
  }
}
const kinds = onlyTasks ? ["task"] : ["task", "followup"];
const cells = tasks.flatMap((task) => kinds.map((kind) => ({ task, kind })));
const runsOf = (version, { task, kind }) =>
  scored.filter((run) => run.version === version && run.task === task && run.kind === kind);

const mean = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
const percent = (run) => (100 * run.result.passed) / run.result.total;
/** The middle run. One very expensive run does not move it. */
const middle = (numbers) => {
  const sorted = [...numbers].sort((x, y) => x - y);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2;
};
/** Each task and kind counts the same, however many tests it has. */
const average = (version, value, only = cells, typical = mean) =>
  mean(only.map((cell) => typical(runsOf(version, cell).map(value))));
const of = (key) => (run) => run.result[key] ?? NaN;
const show = (n, digits = 0) => (Number.isFinite(n) ? n.toFixed(digits) : "-");

const counts = (version) => cells.map((cell) => runsOf(version, cell).length);
const complete = (version) =>
  Math.min(...counts(version)) >= RUNS && Number.isFinite(average(version, of("outputTokens")) + average(version, of("tokens")));
const shown = page ? pageVersions : round ? round.versions : allVersions.filter((version) => versions.includes(version) || Math.max(...counts(version)));

const row = (values) => console.log(`| ${values.join(" | ")} |`);
function table(titles, value) {
  row(["", ...titles]);
  row(["---", ...titles.map(() => "---:")]);
  for (const version of shown) row([version, ...value(version)]);
}

console.log("Runs that are scored\n");
const titles = cells.map(({ task, kind }) => (kind === "task" ? task : `${task}, change`));
table(titles, counts);

console.log("\nTests passed in %, with the lowest and highest run\n");
table([...titles, "all"], (version) => [
  ...cells.map((cell) => {
    const all = runsOf(version, cell).map(percent);
    return all.length ? `${show(mean(all), 1)} (${show(Math.min(...all))} to ${show(Math.max(...all))})` : "-";
  }),
  show(average(version, percent), 1),
]);

const columns = [
  ["output tokens", "outputTokens"],
  ["all tokens", "tokens"],
  ["missed repaints", "missedRepaints", 2],
  ["lines", "codeLines"],
  ["code tokens", "codeTokens"],
  ["JS gzip, B", "jsGzip"],
  ["type errors", "typeErrors", 2],
  ["console errors", "consoleErrors", 2],
];
console.log("\nAverage of a run\n");
table(
  columns.map(([title]) => title),
  (version) => columns.map(([, key, digits]) => show(average(version, of(key)), digits))
);

/** Tokens of code that a change has added. */
const addedTokens = (run) => run.result.codeTokens - scored.find(({ id }) => id === run.from)?.result.codeTokens;
const over = (kind, version, value) =>
  mean(tasks.map((task) => mean(runsOf(version, { task, kind }).map(value))));
const before = (version) => over("task", version, of("codeTokens"));
const after = (version) => over("followup", version, of("codeTokens"));
const added = (version) => over("followup", version, addedTokens);

if (!onlyTasks) {
  console.log("\nHow the code grows: tokens of code, average of the tasks\n");
  table(["first version", "after the change", "added"], (version) =>
    [before, after, added].map((count) => show(count(version)))
  );
}

for (const { id, version, result } of scored) {
  const odd = [...(result.outside ?? []), ...(result.outsideSrc ?? []).map((path) => `code in ${path}`), ...result.addedPackages, ...(result.finished === false ? ["did not finish"] : [])];
  if (odd.length) console.log(`\nLook at run ${id} (${version}):`, ...odd);
}

/**
 * An average like `average()`, of runs that are drawn again at random. A change starts from the app
 * of its first run and inherits its mistakes, so the two are drawn together.
 */
function drawnAgain(version, value, typical = mean, some = tasks) {
  const sums = some.map((task) => {
    const starts = runsOf(version, { task, kind: "task" });
    const drawn = starts.map(() => starts[Math.floor(Math.random() * starts.length)]);
    const parts = [typical(drawn.map(value))];
    if (!onlyTasks) {
      const changes = drawn.flatMap(({ id }) => runsOf(version, { task, kind: "followup" }).filter((run) => run.from === id));
      parts.push(changes.length ? mean(changes.map(value)) : NaN);
    }
    return parts;
  });
  return mean(sums.flat());
}
/** 90% of the results of `compare` when the runs are drawn again, 5,000 times. */
function interval(a, b, value, compare, typical, some) {
  const all = Array.from({ length: 5000 }, () => compare(drawnAgain(a, value, typical, some), drawnAgain(b, value, typical, some)))
    .filter(Number.isFinite)
    .sort((x, y) => x - y);
  return [all[Math.floor(all.length * 0.05)], all[Math.ceil(all.length * 0.95) - 1]];
}
const aheadRange = (a, b) => interval(a, b, percent, (x, y) => x - y);
const savesRange = (a, b, key = "outputTokens", typical, some) => interval(a, b, of(key), (x, y) => 1 - x / y, typical, some);
/** By how many points a is better than b. */
const ahead = (a, b, only) => average(a, percent, only) - average(b, percent, only);
/** 0.25 means: a uses 25% fewer than b. */
const saves = (a, b, key, typical, only = cells) => 1 - average(a, of(key), only, typical) / average(b, of(key), only, typical);

function compare(a, b) {
  const [low, high] = aheadRange(a, b);
  const [less, more] = savesRange(a, b);
  console.log(
    `- ${a} and ${b}: ${show(ahead(a, b), 1)} points (${show(low, 1)} to ${show(high, 1)}), ` +
      `${show(100 * saves(a, b, "outputTokens"))}% fewer output tokens (${show(100 * less)} to ${show(100 * more)}), ${show(100 * saves(a, b, "tokens"))}% fewer in all`
  );
}

console.log("\nCompared\n");
if (round) {
  const [before, after] = round.versions;
  if (!round.versions.every(complete)) {
    console.log(`No verdict. It needs ${RUNS} scored runs with tokens for each task, for ${round.versions.join(" and ")}.`);
  } else {
    compare(after, before);
    const saved = saves(after, before, "tokens");
    const [low, high] = savesRange(after, before, "tokens");
    const typically = saves(after, before, "tokens", middle);
    const tests = ahead(after, before);
    const [worst, best] = aheadRange(after, before);
    const line = (name, value, range) => console.log(`- ${name}: ${show(100 * value, 1)}% fewer (${range.map((n) => show(100 * n, 1)).join(" to ")})`);
    line("all tokens", saved, [low, high]);
    line("all tokens, middle run of each task", typically, savesRange(after, before, "tokens", middle));
    // A builder that was stopped has tokens, but no price.
    const priced = round.versions.every((version) => cells.every((cell) => runsOf(version, cell).every(({ result }) => result.dollars != null)));
    if (priced) line("price", saves(after, before, "dollars"), savesRange(after, before, "dollars"));
    else console.log("- price: not known for every run");

    console.log("\nTokens saved in each task, in %. What we say is about all of them together\n");
    row(["Task", "all tokens", "middle run", "tests, points", "all other tasks without it"]);
    row(["---", "---:", "---:", "---:", "---:"]);
    const cell = (some, typical) => {
      const range = savesRange(after, before, "tokens", typical, some).map((n) => show(100 * n)).join(" to ");
      return `${show(100 * saves(after, before, "tokens", typical, cells.filter(({ task }) => some.includes(task))))} (${range})`;
    };
    for (const task of tasks)
      row([task, cell([task]), cell([task], middle), show(ahead(after, before, cells.filter((one) => one.task === task)), 1), cell(tasks.filter((other) => other !== task))]);
    // Named, but never left out. The limits are from before the first run, see README.md.
    for (const one of cells) {
      const runs = round.versions.flatMap((version) => runsOf(version, one));
      const stopped = runs.filter(({ result }) => result.finished === false).length;
      if (runs.every(({ result }) => result.passed === result.total)) console.log(`\n${one.task} was TOO EASY for its tests: every builder passed all. It still counts.`);
      if (mean(runs.map(percent)) < 50 || stopped > runs.length / 4) console.log(`\n${one.task} was TOO HARD: ${show(mean(runs.map(percent)))}% of the tests passed, ${stopped} of ${runs.length} did not finish. It still counts.`);
    }
    const cheaper = saved >= 0.1 && low > 0 && typically >= (round.medianAtLeast ?? -Infinity) && tests >= -1;
    const better = tests >= 3 && worst > 0 && saved > -0.1;
    if (hint) console.log("\nONLY A HINT, no verdict");
    else if (cheaper || better) console.log(`\n${round.what} HELPS with new apps: ${cheaper ? "fewer tokens" : "more tests passed"}`);
    else if (best < 0 || (high < 0.1 && tests < 3)) console.log(`\n${round.what} DOES NOT HELP with new apps`);
    else console.log("\nNOT SHOWN, neither that it helps with new apps nor that it does not");
  }
} else if (page) {
  if (!pageVersions.every(complete)) {
    console.log(`No verdict yet. It needs ${RUNS} scored runs with tokens for each task, for ${pageVersions.join(" and ")}.`);
  } else {
    compare("jods-page", "jods-npm");
    const [low, high] = savesRange("jods-page", "jods-npm", "tokens");
    const saved = saves("jods-page", "jods-npm", "tokens");
    console.log(`- all tokens: ${show(100 * saved, 1)}% fewer (${show(100 * low, 1)} to ${show(100 * high, 1)})`);
    console.log(saved >= 0.25 && low > 0 && ahead("jods-page", "jods-npm") >= -1 ? "\nREACHED" : "\nNOT REACHED");
  }
} else if (short) {
  if (!complete("jods") || !complete("jods-both")) {
    console.log(`No verdict yet. It needs ${RUNS} scored runs with tokens for each task, for jods and jods-both.`);
  } else {
    compare("jods-both", "jods");
    const tests = ahead("jods-both", "jods");
    const less = ["outputTokens", "codeTokens"].filter((key) => {
      const [low, high] = savesRange("jods-both", "jods", key);
      const saved = saves("jods-both", "jods", key);
      console.log(`- ${key}: ${show(100 * saved, 1)}% fewer (${show(100 * low, 1)} to ${show(100 * high, 1)})`);
      return saved >= 0.1 && low > 0;
    });
    if (tests >= -1 && less.length) console.log(`\nMERGE the short form: fewer ${less.join(" and ")}`);
    else console.log("\nDO NOT MERGE the short form for now");
  }
} else if (first && versions.every(complete)) {
  for (const other of versions.slice(1)) compare("jods", other);
  const better = ["preact", "react"].filter((other) => ahead(other, "jods") >= 5 && aheadRange(other, "jods")[0] > 0);
  const sign = ahead("jods", "lit-html") >= 5 || (ahead("jods", "lit-html") >= -1 && saves("jods", "lit-html", "outputTokens") >= 0.15);
  // This round is too small to keep the claim. It can only end the matter early.
  if (better.length) console.log(`\nSTOP and drop "best for agents": ${better.join(" and ")} did better`);
  else if (!sign) console.log('\nSTOP and drop "best for agents": no sign that jods helps more than plain objects');
  else console.log("\nGO ON with the full round. This one is too small to keep the claim");
} else if (versions.every(complete)) {
  for (const other of versions.slice(1)) compare("jods", other);

  const plain = ahead("jods", "lit-html");
  const byTests = plain >= 10;
  const byTokens =
    plain >= -1 && saves("jods", "lit-html", "outputTokens") >= 0.25 && saves("jods", "lit-html", "tokens") >= 0;
  const sureTests = (a, b) => aheadRange(a, b)[0] > 0;
  const sureTokens = (a, b) => savesRange(a, b)[0] > 0;
  /** Those that did better than jods, and whether that is more than chance. */
  const rivals = ["preact", "react"].flatMap((other) => {
    const tests = ahead(other, "jods") >= 5;
    const tokens = ahead(other, "jods") >= -1 && saves(other, "jods", "outputTokens") >= 0.25;
    if (!tests && !tokens) return [];
    return [{ other, sure: (tests && sureTests(other, "jods")) || (tokens && sureTokens(other, "jods")) }];
  });
  const better = rivals.filter(({ sure }) => sure).map(({ other }) => other);
  const provenTests = byTests && sureTests("jods", "lit-html");
  const provenTokens = byTokens && sureTokens("jods", "lit-html");
  const proven = provenTests || provenTokens;
  const unsure = proven ? rivals.length > 0 : byTests || byTokens || plain > 5;
  // "packing" is saving, undo and two tabs, which only jods has built in.
  const elsewhere = cells.filter(({ task }) => task !== "packing");
  const fewerElsewhere =
    1 - average("jods", of("outputTokens"), elsewhere) / average("lit-html", of("outputTokens"), elsewhere);
  // One lead that decided and is also there without "packing" is enough.
  const onlyPacking =
    !(provenTests && ahead("jods", "lit-html", elsewhere) >= 5) && !(provenTokens && fewerElsewhere >= 0.1);
  const extended = versions.every((version) => Math.min(...counts(version)) >= 2 * RUNS);

  let verdict;
  if (better.length) verdict = `DROP "best for agents": ${better.join(" and ")} did better`;
  else if (unsure && !extended) verdict = "NOT SURE: run five more of everything, once, and look again";
  else if (!proven || unsure) verdict = 'DROP "best for agents", and skip the new core';
  else verdict = `KEEP "best for agents": ${provenTests ? "more tests passed" : "fewer tokens"} than with plain objects`;
  if (verdict.startsWith("KEEP") && onlyPacking) {
    verdict = 'KEEP it only as "best for agents in apps with saving and undo": without "packing" the lead is gone';
  }
  console.log(`\n${verdict}`);

  const others = versions.slice(1);
  const smaller = others.every((other) => after("jods") <= 0.9 * after(other) && ahead("jods", other) >= -1);
  const slower = others.every((other) => added("jods") <= 0.9 * added(other));
  console.log(smaller ? 'KEEP "smaller code bases"' : 'DROP "smaller code bases"');
  console.log(slower ? 'KEEP "grows more slowly"' : 'DROP "grows more slowly"');
} else console.log(`No verdict yet. It needs ${RUNS} scored runs with tokens in each column, for ${versions.join(", ")}.`);
