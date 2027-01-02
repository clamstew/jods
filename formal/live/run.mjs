// Runs every configuration in formal/live with TLC and compares the outcome
// with the expected one.
//
//   node formal/live/run.mjs             run all configurations
//   node formal/live/run.mjs v700        run one configuration by id
//   node formal/live/run.mjs --trace     also print counterexample traces
//   node formal/live/run.mjs --keep      keep the temporary TLC logs
//
// Exits 0 only when every selected configuration matches its expectation.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// expect is "pass" or the name of the invariant that must be violated.
const CHECKS = [
  // Current fixed protocol (c8287b6a2, #740, #741, #742, #752)
  { id: "no-refusal", module: "LiveProtocolNoRefusal", cfg: "LiveProtocolNoRefusal.cfg", expect: "pass" },
  { id: "fixed", module: "LiveProtocol", cfg: "LiveProtocol_fixed.cfg", expect: "pass" },
  { id: "fixed-key", module: "LiveProtocol", cfg: "LiveProtocol_fixed_key.cfg", expect: "pass" },
  { id: "fixed-disk5", module: "LiveProtocol", cfg: "LiveProtocol_fixed_disk5.cfg", expect: "pass" },
  { id: "fixed-ts3", module: "LiveProtocol", cfg: "LiveProtocol_fixed_ts3.cfg", expect: "pass" },
  { id: "fixed-ts3-reach", module: "LiveProtocol", cfg: "LiveProtocol_fixed_ts3_reach.cfg", expect: "NoQuiescentTs3WithThreeWrites" },
  // Historical pre-fix expectations (3ffd2113e, kept as regression checks on the model)
  { id: "v700", module: "LiveProtocol", cfg: "LiveProtocol_v700.cfg", expect: "RefusedGoneEverywhere" }, // pre-fix #740
  { id: "fixed-attempt", module: "LiveProtocol", cfg: "LiveProtocol_fixed-attempt.cfg", expect: "RefusedGoneEverywhere" }, // pre-fix #741
  { id: "v700-done", module: "LiveProtocol", cfg: "LiveProtocol_v700_done.cfg", expect: "AllowedWritesSettled" }, // pre-fix #742
  { id: "v700-lost", module: "LiveProtocol", cfg: "LiveProtocol_v700_lost.cfg", expect: "ConcurrentAllowedWriteNeverLost" }, // pre-fix #741
  { id: "fixed-attempt-lost", module: "LiveProtocol", cfg: "LiveProtocol_fixed-attempt_lost.cfg", expect: "ConcurrentAllowedWriteNeverLost" }, // pre-fix #741
  { id: "v700-lost-general", module: "LiveProtocol", cfg: "LiveProtocol_v700_lost_general.cfg", expect: "AllowedWriteNeverLost" }, // pre-fix #741 / #752
];

function fail(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const flags = new Set(["--trace", "--keep", "--help"]);
const selectedIds = args.filter((a) => !a.startsWith("-"));
for (const a of args) {
  if (a.startsWith("-") && !flags.has(a)) fail("Unknown option: " + a);
}
if (args.includes("--help")) {
  console.log("Usage: node formal/live/run.mjs [--trace] [--keep] [" + CHECKS.map((c) => c.id).join(" | ") + " ...]");
  process.exit(0);
}
for (const id of selectedIds) {
  if (!CHECKS.some((c) => c.id === id)) fail("Unknown configuration: " + id + ". Known: " + CHECKS.map((c) => c.id).join(", "));
}
const configured = new Set(CHECKS.map((c) => c.cfg));
for (const f of readdirSync(HERE)) {
  if (f.endsWith(".cfg") && !configured.has(f)) fail(f + " is not registered in CHECKS in formal/live/run.mjs");
}

const jar = path.resolve(process.env.TLA2TOOLS_JAR || path.resolve(HERE, "..", "tools", "tla2tools.jar"));
if (!existsSync(jar)) fail("TLC jar not found: " + jar + ". Set TLA2TOOLS_JAR or put tla2tools.jar at formal/tools/tla2tools.jar.");

const workers = process.env.TLC_WORKERS || "2";
if (!/^[1-9][0-9]*$/.test(workers)) fail("TLC_WORKERS must be a positive integer, got: " + workers);

// The whole run, and each configuration inside it, gets a unique directory.
const tmp = mkdtempSync(path.join(os.tmpdir(), "live-model-" + process.pid + "-"));
const keep = args.includes("--keep");
function cleanup() {
  if (!keep) rmSync(tmp, { recursive: true, force: true });
}
for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143]]) {
  process.on(signal, () => {
    cleanup();
    process.exit(code);
  });
}

function classify(r, out) {
  const violations = [...out.matchAll(/Error: Invariant (\w+) is violated/g)].map((m) => m[1]);
  const errors = [...out.matchAll(/^Error: (.*)$/gm)].map((m) => m[1]);
  const generated = [...out.matchAll(/(\d+) states generated, (\d+) distinct states found/g)].pop();
  if (r.error || r.signal || !generated || Number(generated[2]) === 0) return "error";
  const success = out.includes("Model checking completed. No error has been found.");
  if (r.status === 0 && success && errors.length === 0) return "pass";
  // Only a single invariant violation counts as a counterexample.
  if (r.status !== 0 && !success && violations.length > 0 && new Set(violations).size === 1) {
    const other = errors.filter((e) => !/^Invariant \w+ is violated/.test(e) && e !== "The behavior up to this point is:");
    if (other.length === 0) return violations[0];
  }
  return "error";
}

const describe = (x) => (x === "pass" ? "pass" : x === "error" ? "error" : "violates " + x);

let failed = 0;
const results = [];
try {
  const selected = CHECKS.filter((c) => selectedIds.length === 0 || selectedIds.includes(c.id));
  for (const check of selected) {
    const dir = mkdtempSync(path.join(tmp, check.id + "-"));
    for (const f of readdirSync(HERE)) {
      if (f.endsWith(".tla")) copyFileSync(path.join(HERE, f), path.join(dir, f));
    }
    const cfg = path.join(dir, check.id + ".cfg");
    copyFileSync(path.join(HERE, check.cfg), cfg);
    const started = Date.now();
    const r = spawnSync(
      process.env.JAVA || "java",
      ["-XX:+UseParallelGC", "-Djava.io.tmpdir=" + dir, "-cp", jar, "tlc2.TLC",
        "-workers", workers, "-deadlock",
        "-metadir", path.join(dir, "states"), "-config", cfg, check.module + ".tla"],
      { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] }
    );
    const seconds = (Date.now() - started) / 1000;
    const out = (r.stdout || "") + (r.stderr || "") + (r.error ? "\n" + r.error.message + "\n" : "");
    writeFileSync(path.join(dir, "tlc.log"), out);
    const actual = classify(r, out);
    const counts = [...out.matchAll(/(\d+) states generated, (\d+) distinct states found/g)].pop();
    const states = [...out.matchAll(/^State (\d+):/gm)];
    const depthMatch = [...out.matchAll(/The depth of the complete state graph search is (\d+)/g)].pop();
    const depth = actual === "pass"
      ? (depthMatch ? depthMatch[1] : "?")
      : (states.length ? states[states.length - 1][1] : "?");
    const ok = actual === check.expect;
    if (!ok) failed++;
    const version = out.match(/^TLC2 Version .*$/m);
    if (version && results.length === 0) console.log(version[0]);
    results.push(check.id);
    console.log(
      (ok ? "OK   " : "FAIL ") + check.id + ": " + describe(actual) + " (expected " + describe(check.expect) + "); " +
      (counts ? counts[1] : "?") + " states generated, " + (counts ? counts[2] : "?") + " distinct, depth " + depth +
      ", " + seconds.toFixed(1) + " s"
    );
    const traceStart = out.search(/Error: Invariant \w+ is violated/);
    if (args.includes("--trace") && traceStart >= 0) {
      const rest = out.slice(traceStart);
      const end = rest.search(/^\d+ states generated, /m);
      console.log((end >= 0 ? rest.slice(0, end) : rest).trim());
    }
    if (!ok) {
      console.error("Unexpected result for " + check.cfg + " (TLC exit " + (r.status ?? r.signal ?? "unknown") + "). TLC output:");
      console.error(out);
    }
  }
} finally {
  cleanup();
  if (keep) console.log("TLC logs kept in " + tmp);
}

if (failed) {
  console.error(failed + " configuration(s) did not match the expected result. See formal/live/README.md.");
  process.exitCode = 1;
} else {
  console.log("All " + results.length + " configuration(s) matched the expected result.");
}
