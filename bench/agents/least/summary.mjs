// Counts the code of all apps with count.mjs, and applies the rule in README.md.
//   AGENT_BENCH_DIR=<new runs> node bench/agents/least/summary.mjs <folder of recorded runs> ...
//   ... --save        also writes runs.json, with one line for each run
//   ... --corrected   with the tests as corrected on 2026-12-25, from ../rescored.json
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cache, here, readJson, tasks, work, writeTemplate } from "../lib.mjs";

export const libraries = ["svelte", "vue", "angular", "solid", "preact", "react"];
const PASS = 16; // of 17 hidden tests

/** Random numbers that are the same each time. */
export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const mean = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

/** How many more `key` a library has than jods: the average of the tasks, and 90% of it when runs are drawn again. */
export function difference(runs, library, key, passes) {
  const cell = (version, task) => runs.filter((run) => run.version === version && run.task === task && passes(run)).map((run) => run[key]);
  const pairs = tasks.map((task) => [cell(library, task), cell("jods", task)]);
  const used = tasks.filter((_, i) => pairs[i].every((numbers) => numbers.length >= 2));
  if (!used.length) return { used };
  const cells = pairs.filter((_, i) => used.includes(tasks[i]));
  const next = random(484);
  const again = (numbers) => mean(numbers.map(() => numbers[Math.floor(next() * numbers.length)]));
  const drawn = Array.from({ length: 10_000 }, () => mean(cells.map(([a, b]) => again(a) - again(b)))).sort((a, b) => a - b);
  return { used, more: mean(cells.map(([a, b]) => mean(a) - mean(b))), low: drawn[500], high: drawn[9499] };
}

export function verdict(runs) {
  const nearly = (run) => run.passed >= PASS;
  const all = (run) => run.passed === run.total;
  const lines = ["lines", "ownLines"];
  const over = libraries.filter((library) => lines.some((key) => [nearly, all].some((passes) => difference(runs, library, key, passes).high < 0)));
  if (over.length) return `NOT the least code: fewer lines with ${over.join(" and ")}`;
  const holds = libraries.every((library) =>
    lines.every((key) => difference(runs, library, key, nearly).low > 0) && !(difference(runs, library, "tokens", nearly).high < 0));
  return holds ? "The least code, for these three apps" : 'NOT SHOWN: do not say "least"';
}

async function main() {
  const { count, linesOf, sources, split } = await import("./count.mjs");
  const load = createRequire(join(cache, "prettier/package.json"));
  const prettier = existsSync(join(cache, "prettier/node_modules")) && load("prettier");
  const options = { angular: { parser: "angular" } };
  /** Lines when all apps are written in the same style. */
  async function sameStyle(files, version) {
    if (!prettier) return NaN;
    let lines = 0;
    for (const { name, text } of files) {
      const more = name.endsWith(".html") ? options[version] : {};
      const plugins = name.endsWith(".svelte") ? [load.resolve("prettier-plugin-svelte")] : [];
      lines += linesOf(split(name, await prettier.format(text, { filepath: name, plugins, ...more })).code).length;
    }
    return lines;
  }

  const starts = new Map();
  /** Lines that were not in the start of the library already. */
  function ownLines(files, version) {
    if (!starts.has(version)) {
      const folder = mkdtempSync(join(tmpdir(), "start-"));
      writeTemplate(version, folder);
      starts.set(version, sources(folder));
      rmSync(folder, { recursive: true });
    }
    let own = 0;
    for (const { name, text } of files) {
      const given = linesOf(split(name, starts.get(version).find((file) => file.name === name)?.text ?? "").code);
      for (const line of linesOf(split(name, text).code)) {
        const at = given.indexOf(line);
        if (at < 0) own++;
        else given.splice(at, 1);
      }
    }
    return own;
  }

  const folders = [work, ...process.argv.slice(2).filter((word) => !word.startsWith("--"))];
  const again = new Map(readJson(join(here, "rescored.json")).map((run) => [run.id, run.after]));
  const runs = [];
  for (const folder of folders) {
    for (const { id, version, task, kind, result } of readJson(join(folder, "runs.json"))) {
      if (!result || kind !== "task" || !["jods", ...libraries].includes(version)) continue;
      const files = sources(join(folder, "results", id, "app"));
      const { passed, total, tokens, outputTokens, typeErrors, consoleErrors } = result;
      const code = count(files);
      runs.push({
        id, version, task, passed, passedCorrected: again.get(id) ?? passed, total, lines: code.lines, tokens: code.tokens, ownLines: ownLines(files, version), styleLines: code.styleLines,
        sameStyle: await sameStyle(files, version), allTokens: tokens, outputTokens, typeErrors, consoleErrors, new: folder === work,
      });
    }
  }
  if (process.argv.includes("--save")) writeFileSync(join(import.meta.dirname, "runs.json"), `[\n${runs.map((run) => "  " + JSON.stringify(run)).join(",\n")}\n]\n`);

  if (process.argv.includes("--corrected")) for (const run of runs) run.passed = run.passedCorrected;

  const row = (values) => console.log(`| ${values.join(" | ")} |`);
  const show = (n, digits = 0) => (Number.isFinite(n) ? n.toLocaleString("en", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "-");
  const versions = ["jods", ...libraries].filter((version) => runs.some((run) => run.version === version));
  const of = (version, task, passes = () => true) => runs.filter((run) => run.version === version && run.task === task && passes(run));
  const nearly = (run) => run.passed >= PASS;
  const average = (version, key, passes) => mean(tasks.map((task) => mean(of(version, task, passes).map((run) => run[key]))));

  console.log(`Averages of the three tasks. Tests and tokens used: all runs. Code: apps that pass at least ${PASS} of 17 tests\n`);
  row(["", "runs", "tests passed", "apps that pass", "all 17", "lines", "tokens of code", "lines without the start", "lines, same style", "style lines", "output tokens", "all tokens"]);
  row(["---", ...Array(11).fill("---:")]);
  for (const version of versions) {
    const mine = runs.filter((run) => run.version === version);
    row([
      version, mine.length, `${show(100 * mean(tasks.map((task) => mean(of(version, task).map((run) => run.passed / run.total)))), 1)}%`,
      mine.filter(nearly).length, mine.filter((run) => run.passed === run.total).length,
      ...["lines", "tokens", "ownLines", "sameStyle", "styleLines"].map((key) => show(average(version, key, nearly))),
      ...["outputTokens", "allTokens"].map((key) => show(average(version, key))),
    ]);
  }

  console.log("\nLines for each task: average, with the shortest and the longest app that passes\n");
  row(["", ...tasks]);
  row(["---", ...tasks.map(() => "---:")]);
  for (const version of versions) {
    row([version, ...tasks.map((task) => {
      const lines = of(version, task, nearly).map((run) => run.lines);
      return lines.length ? `${show(mean(lines))} (${Math.min(...lines)} to ${Math.max(...lines)}, ${lines.length} apps)` : "no app passes";
    })]);
  }

  const everyApp = () => true;
  for (const [title, passes] of [
    [`apps with at least ${PASS} of 17 tests`, nearly],
    ["only apps with all 17 tests", (run) => run.passed === run.total],
    // Added after the runs. The verdict does not use them.
    ["all apps", everyApp],
    ['all apps, without "packing"', (run) => run.task !== "packing"],
    ...tasks.map((task) => [`all apps, only "${task}"`, (run) => run.task === task]),
  ]) {
    console.log(`\nMore than jods, ${title}: average and 90% range\n`);
    row(["", "tasks", "lines", "tokens of code", "lines without the start", "lines, same style"]);
    row(["---", "---", "---:", "---:", "---:", "---:"]);
    for (const library of libraries.filter((library) => versions.includes(library))) {
      const parts = ["lines", "tokens", "ownLines", "sameStyle"].map((key) => difference(runs, library, key, passes));
      row([library, parts[0].used.join(", ") || "none", ...parts.map(({ more, low, high }) => (Number.isFinite(more) ? `${show(more)} (${show(low)} to ${show(high)})` : "-"))]);
    }
  }
  const missing = libraries.filter((library) => tasks.some((task) => of(library, task).length < (["preact", "react"].includes(library) ? 3 : 4)));
  console.log(missing.length ? `\nNo verdict yet. Runs are missing for ${missing.join(", ")}` : `\n${verdict(runs)}`);
}

if (process.argv[1] === import.meta.filename) await main();
