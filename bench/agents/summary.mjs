// Puts all scored runs together and compares them with the pass line in README.md.
//   node bench/agents/summary.mjs
import { allVersions, readLedger, tasks, versions } from "./lib.mjs";

const RUNS = 5; // for each version, task and kind
const scored = readLedger().filter((run) => run.result);
const cells = tasks.flatMap((task) => ["task", "followup"].map((kind) => ({ task, kind })));
const runsOf = (version, { task, kind }) =>
  scored.filter((run) => run.version === version && run.task === task && run.kind === kind);

const mean = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
const percent = (run) => (100 * run.result.passed) / run.result.total;
/** Each task and kind counts the same, however many tests it has. */
const average = (version, value, pick = (runs) => runs) =>
  mean(cells.map((cell) => mean(pick(runsOf(version, cell)).map(value))));
const of = (key) => (run) => run.result[key] ?? NaN;
const show = (n, digits = 0) => (Number.isFinite(n) ? n.toFixed(digits) : "-");

const counts = (version) => cells.map((cell) => runsOf(version, cell).length);
const complete = (version) =>
  Math.min(...counts(version)) >= RUNS && Number.isFinite(average(version, of("outputTokens")) + average(version, of("tokens")));
const shown = allVersions.filter((version) => versions.includes(version) || Math.max(...counts(version)));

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

console.log("\nHow the code grows: tokens of code, average of the tasks\n");
table(["first version", "after the change", "added"], (version) =>
  [before, after, added].map((count) => show(count(version)))
);

for (const { id, version, result } of scored) {
  const odd = [...(result.outside ?? []), ...result.addedPackages, ...(result.finished === false ? ["did not finish"] : [])];
  if (odd.length) console.log(`\nLook at run ${id} (${version}):`, ...odd);
}

/** 90% of the differences when the runs are drawn again at random, 5,000 times. */
function interval(a, b) {
  const again = (runs) => runs.map(() => runs[Math.floor(Math.random() * runs.length)]);
  const all = Array.from({ length: 5000 }, () => average(a, percent, again) - average(b, percent, again));
  all.sort((x, y) => x - y);
  return [all[250], all[4749]];
}
/** By how many points a is better than b. */
const ahead = (a, b) => average(a, percent) - average(b, percent);
/** 0.25 means: a uses 25% fewer than b. */
const saves = (a, b, key) => 1 - average(a, of(key)) / average(b, of(key));

function compare(a, b) {
  const [low, high] = interval(a, b);
  console.log(
    `- ${a} and ${b}: ${show(ahead(a, b), 1)} points (${show(low, 1)} to ${show(high, 1)}), ` +
      `${show(100 * saves(a, b, "outputTokens"))}% fewer output tokens, ${show(100 * saves(a, b, "tokens"))}% fewer in all`
  );
}

console.log("\nCompared\n");
if (versions.every(complete)) {
  for (const other of versions.slice(1)) compare("jods", other);

  const plain = ahead("jods", "lit-html");
  const byTests = plain >= 10;
  const byTokens =
    plain >= -1 && saves("jods", "lit-html", "outputTokens") >= 0.25 && saves("jods", "lit-html", "tokens") >= 0;
  const better = ["preact", "react"].filter(
    (other) =>
      ahead(other, "jods") >= 5 || (ahead(other, "jods") >= -1 && saves(other, "jods", "outputTokens") >= 0.25)
  );
  const unsure = !byTokens && (byTests ? interval("jods", "lit-html")[0] <= 0 : plain > 5);
  const extended = versions.every((version) => Math.min(...counts(version)) >= 2 * RUNS);

  let verdict;
  if (better.length) verdict = `DROP "best for agents": ${better.join(" and ")} did better`;
  else if (unsure && !extended) verdict = "NOT SURE: run five more of everything, once, and look again";
  else if (unsure || !(byTests || byTokens)) verdict = 'DROP "best for agents", and skip the new core';
  else verdict = `KEEP "best for agents": ${byTests ? "more tests passed" : "fewer tokens"} than with plain objects`;
  console.log(`\n${verdict}`);

  const others = versions.slice(1);
  const smaller = others.every((other) => after("jods") <= 0.9 * after(other) && ahead("jods", other) >= -1);
  const slower = others.every((other) => added("jods") <= 0.9 * added(other));
  console.log(smaller ? 'KEEP "smaller code bases"' : 'DROP "smaller code bases"');
  console.log(slower ? 'KEEP "grows more slowly"' : 'DROP "grows more slowly"');
} else console.log(`No verdict yet. It needs ${RUNS} scored runs with tokens in each column, for ${versions.join(", ")}.`);

if (complete("jods") && complete("jods-both")) {
  console.log("\nThe side question, not part of the verdict:\n");
  compare("jods-both", "jods");
  const tests = ahead("jods-both", "jods");
  const less = Math.max(...["codeLines", "outputTokens", "tokens"].map((key) => saves("jods-both", "jods", key)));
  console.log(`- lines: ${show(100 * saves("jods-both", "jods", "codeLines"))}% fewer`);
  if (tests < 0) console.log("\nDo not merge the short form: fewer tests passed");
  else if (less >= 0.1) console.log("\nMerge the short form, if a look at the code shows that it was used for the right components");
  else console.log("\nThe short form stays a proposal");
}
