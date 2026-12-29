// Everything formal/protocols checks, in the order CI runs it.  Exits 1 if
// any part fails.  `--self-test` also proves that each replay catches a
// model that is wrong in one rule.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { HERE } from "./tlc.mjs";

const self = process.argv.includes("--self-test") ? ["--self-test"] : [];
const parts = [
  ["TLC: every property against its expected result", "run.mjs", []],
  ["JS reproductions of every counterexample", "repro.mjs", []],
  ["replay SyncPeers against the build", "replay-sync.mjs", self],
  ["replay SyncList against the build", "replay-list.mjs", self],
  ["replay PersistTabs against the build", "replay-persist.mjs", self],
  ["replay PersistSync against the build", "replay-persist-sync.mjs", self],
  ["replay PersistVersions against the build", "replay-versions.mjs", self],
  ["replay LazyCore against @preact/signals-core", "replay-core.mjs", self],
  ["every order of a delete and edits, on the real sync()", "every-order.mjs", []],
  ["random programs for tabs with jods/persist/local", "random-tabs.mjs", self],
  ["random test of jods/stream (not a model)", "random-stream.mjs", []],
];

// Preliminary parser test, included in CI without changing the list of suites.
const parserTest = spawnSync(process.execPath, [path.join(HERE, "tlc-parser.test.mjs")], { stdio: "inherit" });
if (parserTest.status !== 0) process.exit(1);

let failed = 0;
const lines = [];
for (const [title, file, args] of parts) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(HERE, file), ...args], { stdio: "inherit" });
  const s = ((Date.now() - t) / 1000).toFixed(1);
  if (r.status !== 0) failed++;
  lines.push(`${r.status === 0 ? "passed" : "FAILED"}  ${s.padStart(6)} s  ${title}`);
}
console.log("\n" + lines.join("\n"));
process.exit(failed ? 1 : 0);
