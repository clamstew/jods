// Shows that the apps are right without a bug, and that each planted bug is real: its test fails, and nothing else.
//   node bench/agents/setup.mjs && node bench/review/prove.mjs
import { rmSync } from "node:fs";
import { join } from "node:path";
import { check } from "../agents/check.mjs";
import { work } from "../agents/lib.mjs";
import { bugs } from "./bugs.mjs";
import { apps, place } from "./lib.mjs";

const folder = join(work, `review-proof-${process.pid}`);
let bad = 0;
for (const app of apps.filter(({ name }) => !process.argv[2] || name.startsWith(process.argv[2]))) {
  const known = bugs[app.task];
  const specs = app.task === "timers" ? ["timers", "review-timers"] : ["orders"];
  const run = (ids) => {
    place(folder, app, ids);
    const result = check(folder, app.version, specs);
    return { ...result, failed: result.tests.filter((test) => !test.passed).map((test) => test.name) };
  };
  const ids = Object.keys(known);
  for (const set of [[], ...ids.map((id) => [id]), ids]) {
    const { failed, passed, total, typeErrors } = run(set);
    const wanted = set.map((id) => known[id].test);
    const good = !typeErrors && wanted.every((name) => failed.includes(name)) && failed.every((name) => wanted.includes(name));
    if (!good) bad++;
    console.log(`${good ? "ok  " : "LOOK"} ${app.name} [${set}]: ${passed}/${total}, ${typeErrors} type errors. Failed: ${failed.join("; ") || "none"}`);
  }
}
rmSync(folder, { recursive: true, force: true });
process.exit(bad ? 1 : 0);
