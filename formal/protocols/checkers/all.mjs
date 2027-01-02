// Everything formal/protocols checks, in the order CI runs it.  Exits 1 if
// any part fails.  `--self-test` also proves that each replay catches a
// model that is wrong in one rule.
//
// jods 7 builds dist/live.js. It does not build dist/sync.js,
// dist/sync-protect.js, dist/persist.js or dist/persist-local.js.
// The 6.x jods/persist and jods/persist/local checkers (replay-persist.mjs,
// replay-persist-sync.mjs, replay-versions.mjs, random-tabs.mjs, and the
// persist-* reproductions in repro.mjs) were retired in 7.0 when jods/persist
// was removed (PR #770, commit c056e2522; replaced by jods/live). The remaining 6.x jods/sync scripts still import dist/sync.js
// and dist/sync-protect.js, so this runner skips them with a note.
// The live model is formal/live/run.mjs, which CI runs in .github/workflows/formal-live.yml.
// TLC of the 6.x models still runs: it does not import the build. LazyCore
// and the stream random test still run.
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { HERE } from "./tlc.mjs";

const DIST = process.env.JODS_DIST || path.resolve(HERE, "../../../dist");
const gone = ["sync.js", "sync-protect.js"].filter((file) => !existsSync(path.join(DIST, file)));
const skipSix = gone.length > 0;
if (skipSix) {
  console.log("skip  6.x sync checks: this build has no " + gone.join(", ") + ".");
  console.log("      Those scripts still import the 6.x entries. jods/live is a different protocol (#693).");
  console.log("      6.x persist checkers were retired in 7.0 (replaced by jods/live).");
  console.log("      TLC of the 6.x models still runs. The live model is formal/live/run.mjs.");
}

const self = process.argv.includes("--self-test") ? ["--self-test"] : [];
const parts = [
  ["TLC: every property against its expected result", "run.mjs", []],
  ["JS reproductions of every counterexample", "repro.mjs", [], true],
  ["replay SyncPeers against the build", "replay-sync.mjs", self, true],
  ["replay SyncList against the build", "replay-list.mjs", self, true],
  ["replay LazyCore against @preact/signals-core", "replay-core.mjs", self],
  ["every order of a delete and edits, on the real sync()", "every-order.mjs", [], true],
  ["random test of jods/stream (not a model)", "random-stream.mjs", []],
];

// Preliminary parser test, included in CI without changing the list of suites.
const parserTest = spawnSync(process.execPath, [path.join(HERE, "tlc-parser.test.mjs")], { stdio: "inherit" });
if (parserTest.status !== 0) process.exit(1);

let failed = 0;
const lines = [];
for (const [title, file, args, six] of parts) {
  if (skipSix && six) {
    lines.push(`skipped         ${title}`);
    continue;
  }
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(HERE, file), ...args], { stdio: "inherit" });
  const s = ((Date.now() - t) / 1000).toFixed(1);
  if (r.status !== 0) failed++;
  lines.push(`${r.status === 0 ? "passed" : "FAILED"}  ${s.padStart(6)} s  ${title}`);
}
console.log("\n" + lines.join("\n"));
process.exit(failed ? 1 : 0);
