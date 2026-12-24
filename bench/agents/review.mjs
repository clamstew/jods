// The review benchmark: agents look for six planted bugs in the same app.
//   node bench/agents/review.mjs prove [version]          the bugs are real, each breaks its own test
//   node bench/agents/review.mjs new <version>            makes a folder for a reviewer, prints the prompt
//   node bench/agents/review.mjs judge <id> <transcript>  prints the prompt for the judge
//   node bench/agents/review.mjs score <id> <answer>      takes over the answer of the judge
//   node bench/agents/review.mjs summary
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { check, measureSource } from "./check.mjs";
import { here, pick, placeSolution, readJson, versions, work, writeJson } from "./lib.mjs";
import { bugs, harmless, moreTask, review } from "./review/changes.mjs";

const RUNS = 5;
const file = join(work, "reviews.json");
const reviews = existsSync(file) ? readJson(file) : [];
const planted = (version) => Object.keys(review[version].bugs);

function place(folder, version, ids) {
  const edits = ids.flatMap((id) => review[version].bugs[id]);
  placeSolution(folder, `${version}/packing`, [...review[version].features, ...edits]);
}

function prove(only = versions) {
  let failed = false;
  const report = (good, text) => {
    failed ||= !good;
    console.log(`${good ? "ok  " : "FAIL"} ${text}`);
  };
  const folder = join(work, `review-proof-${process.pid}`);
  for (const version of only) {
    const run = (ids, specs = ["review"]) => {
      place(folder, version, ids);
      const result = check(folder, version, specs);
      return { ...result, failedTests: result.tests.filter((test) => !test.passed).map((test) => test.name) };
    };
    const correct = run([], ["packing", "review"]);
    report(
      correct.passed === correct.total && !correct.typeErrors && !correct.consoleErrors,
      `${version}, correct: ${correct.passed}/${correct.total}, ${correct.codeTokens} tokens of code ${correct.failedTests.join("; ")}`
    );
    const all = run(planted(version));
    const caught = planted(version).filter((id) => all.failedTests.some((name) => name.startsWith(`[${id}]`)));
    report(
      caught.length === planted(version).length && !all.typeErrors,
      `${version}, all ${planted(version).length} bugs, ${all.typeErrors} type errors. Failed: ${all.failedTests.join("; ")}`
    );
    for (const id of planted(version)) {
      const { failedTests } = run([id]);
      // A list that is overwritten here is gone in the other tab too.
      const others = failedTests.filter((name) => !name.startsWith(`[${id}]`) && !(id === "overwrite" && name.startsWith("[repaint]")));
      report(
        failedTests.some((name) => name.startsWith(`[${id}]`)) && !others.length,
        `${version}, only [${id}]: ${failedTests.join("; ") || "nothing fails"}`
      );
    }
    for (const [id, edits] of Object.entries(harmless[version] ?? {})) {
      placeSolution(folder, `${version}/packing`, [...review[version].features, ...edits]);
      const result = check(folder, version, ["packing", "review"]);
      report(result.passed === result.total, `${version}, the mistake for [${id}] does no harm: ${result.passed}/${result.total}`);
    }
    for (const [id, why] of Object.entries(review[version].impossible)) console.log(`     ${version} cannot have [${id}]: ${why}`);
  }
  rmSync(folder, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}

function newReview(version) {
  const folder = mkdtempSync(join(tmpdir(), "app-"));
  place(folder, version, planted(version));
  // Only the code and the task.
  for (const name of ["node_modules", "package.json", "tsconfig.json", "vite.config.ts", "src/style.css"]) {
    rmSync(join(folder, name), { recursive: true, force: true });
  }
  const task = readFileSync(join(here, "tasks/packing/TASK.md"), "utf8");
  writeFileSync(join(folder, "TASK.md"), task.replace("\n## Names", `${moreTask}\n## Names`));
  const id = basename(folder).slice(4);
  const prompt = readFileSync(join(here, "review/prompt.md"), "utf8").replaceAll("{folder}", folder);
  reviews.push({ id, version, folder, codeTokens: measureSource(folder).codeTokens });
  writeJson(file, reviews);
  writeFileSync(join(work, `prompt-${id}.txt`), prompt);
  console.error(`review ${id}: ${version}\nprompt: ${join(work, `prompt-${id}.txt`)}\n`);
  console.log(prompt);
}

function find(id) {
  const found = reviews.find((other) => other.id === id);
  if (!found) throw new Error(`No review ${id}`);
  return found;
}

function judge(id, transcript) {
  const entry = find(id);
  const lines = readFileSync(transcript, "utf8").split("\n").filter((line) => line.startsWith("{")).map((line) => JSON.parse(line));
  const end = lines.findLast((line) => line.type === "result");
  const { input_tokens, cache_creation_input_tokens = 0, cache_read_input_tokens = 0, output_tokens } = end.usage;
  entry.tokensRead = input_tokens + cache_creation_input_tokens + cache_read_input_tokens;
  entry.outputTokens = output_tokens;
  entry.answer = end.result;
  writeJson(file, reviews);
  const list = planted(entry.version).map((id) => `- ${id}: ${bugs[id].text}`);
  console.log(
    readFileSync(join(here, "review/judge.md"), "utf8")
      .replace("{folder}", entry.folder)
      .replace("{bugs}", () => list.join("\n"))
      .replace("{answer}", () => entry.answer)
  );
}

function score(id, answerFile) {
  const entry = find(id);
  const { found, real, wrong } = JSON.parse(readFileSync(answerFile, "utf8").match(/\{[\s\S]*\}/)[0]);
  if (![found, real, wrong].every(Array.isArray)) throw new Error("The answer needs the lists found, real and wrong");
  const unknown = found.filter((bug) => !planted(entry.version).includes(bug));
  if (unknown.length) throw new Error(`Not planted here: ${unknown}`);
  Object.assign(entry, { found: [...new Set(found)], real, wrong });
  writeJson(file, reviews);
  console.log(`${entry.version}: found ${entry.found.length} of ${planted(entry.version).length}, ${wrong.length} false alarms`);
}

function summary() {
  const mean = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;
  const rows = versions.map((version) => {
    const done = reviews.filter((entry) => entry.version === version && entry.found);
    const count = planted(version).length;
    return {
      version,
      reviews: done.length,
      cannotExist: Object.keys(review[version].impossible).join(", ") || "-",
      foundPercent: mean(done.map((entry) => (100 * entry.found.length) / count)),
      missedBugs: mean(done.map((entry) => count - entry.found.length)),
      falseAlarms: mean(done.map((entry) => entry.wrong.length)),
      tokensRead: mean(done.map((entry) => entry.tokensRead)),
      outputTokens: mean(done.map((entry) => entry.outputTokens)),
      codeTokens: mean(done.map((entry) => entry.codeTokens)),
    };
  });
  console.table(rows);
  for (const version of versions) {
    const done = reviews.filter((entry) => entry.version === version && entry.found);
    console.log(version, planted(version).map((id) => `${id} ${done.filter((entry) => entry.found.includes(id)).length}/${done.length}`).join(", "));
  }
  if (rows.some((row) => row.reviews < RUNS)) return console.log(`\nNo verdict yet. It needs ${RUNS} judged reviews of each version.`);
  /** Bugs found, in %, counting only those that both versions have. */
  const share = (version, other) => {
    const both = planted(version).filter((id) => planted(other).includes(id));
    const done = reviews.filter((entry) => entry.version === version && entry.found);
    return mean(done.map((entry) => (100 * both.filter((id) => entry.found.includes(id)).length) / both.length));
  };
  const [jods, ...others] = rows;
  const good = others.every((other) => {
    const points = share("jods", other.version) - share(other.version, "jods");
    const saved = 1 - jods.tokensRead / other.tokensRead;
    console.log(`jods and ${other.version}: ${points.toFixed(1)} points on the bugs both have, ${(100 * saved).toFixed(0)}% fewer tokens read`);
    return points >= -5 && jods.falseAlarms <= other.falseAlarms + 0.5 && (points >= 10 || saved >= 0.1);
  });
  console.log(good ? '\nKEEP "less to review"' : '\nDROP "less to review"');
}

const [command, first, second] = process.argv.slice(2);
if (command === "prove") prove(first && [pick(first, versions, "version")]);
else if (command === "new") newReview(pick(first, versions, "version"));
else if (command === "judge") judge(first, second);
else if (command === "score") score(first, second);
else if (command === "summary") summary();
else console.error("Use prove, new, judge, score or summary.");
