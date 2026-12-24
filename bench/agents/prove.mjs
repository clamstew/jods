// Shows that the hidden tests are fair: the solutions in solutions/ pass all of them,
// and each broken solution in broken.mjs fails the test that should notice it.
//   node bench/agents/prove.mjs                        everything
//   node bench/agents/prove.mjs preact/packing         one solution, and what is broken in it
//   node bench/agents/prove.mjs preact/packing-followup
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { broken } from "./broken.mjs";
import { check } from "./check.mjs";
import { here, placeSolution, work } from "./lib.mjs";

const wanted = process.argv.slice(2);
const solutions = readdirSync(join(here, "solutions")).flatMap((version) =>
  readdirSync(join(here, "solutions", version)).map((name) => `${version}/${name}`)
);
let failed = false;

function run(solution, edits) {
  const [version, name] = solution.split("/");
  const folder = join(work, `prove-${process.pid}`, solution.replace("/", "-"));
  placeSolution(folder, solution, edits);
  const task = name.replace(/-(followup|unusual)$/, "");
  return check(folder, version, name.endsWith("-followup") ? [task, name] : [task]);
}

const describe = (r) =>
  `${r.passed}/${r.total} passed, ${r.codeLines} lines, ${r.codeTokens} tokens of code, ${r.jsGzip} B, ` +
  `${r.typeErrors} type errors, ${r.consoleErrors} console errors` +
  (r.secondTry ? `, ${r.secondTry} only at the second try` : "");

for (const solution of solutions) {
  if (wanted.length && !wanted.includes(solution)) continue;
  const result = run(solution);
  const good = result.passed === result.total && !result.typeErrors && !result.consoleErrors;
  failed ||= !good;
  console.log(`${good ? "ok  " : "FAIL"} ${solution}: ${describe(result)}`);
  if (result.buildError) console.log(result.buildError);
  for (const test of result.tests) if (!test.passed) console.log(`     ✗ ${test.name}\n       ${test.error.split("\n").join("\n       ")}`);
  if (result.consoleMessages.length) console.log("     console:", result.consoleMessages);
  if (!good) continue;

  for (const { name, edits, fails } of broken[solution] ?? []) {
    const tests = run(solution, edits).tests.filter((test) => !test.passed).map((test) => test.name);
    // One mistake must not fail everything, or it would count far too much.
    const caught = fails.every((part) => tests.some((test) => test.includes(part))) && tests.length <= 6;
    failed ||= !caught;
    console.log(`${caught ? "ok  " : "FAIL"}   broken: ${name}\n       fails ${tests.length}: ${tests.join("; ") || "nothing"}`);
  }
}
rmSync(join(work, `prove-${process.pid}`), { recursive: true, force: true });
process.exit(failed ? 1 : 0);
