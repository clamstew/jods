// Shared TLC driver for formal/protocols.  Every run gets its own temp
// directory (no fixed /tmp names), uses at most TLC_WORKERS workers
// (default 2), and returns a parsed result instead of printing prose.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SPEC_DIR = path.resolve(HERE, "..");
const FORMAL = path.resolve(SPEC_DIR, "..");

export function jar() {
  const c = [process.env.TLA2TOOLS_JAR, path.join(FORMAL, "tools", "tla2tools.jar")].filter(Boolean);
  for (const f of c) if (existsSync(f)) return f;
  throw new Error("tla2tools.jar not found: set TLA2TOOLS_JAR or put it at formal/tools/tla2tools.jar");
}

const tlaValue = (v) =>
  typeof v === "boolean" ? (v ? "TRUE" : "FALSE")
  : typeof v === "number" ? String(v)
  : Array.isArray(v) ? "{" + v.map(tlaValue).join(", ") + "}"
  : JSON.stringify(v);

export function cfgText({ constants, invariants = [], properties = [], spec = "Spec", extra = "" }) {
  const lines = [`SPECIFICATION ${spec}`];
  if (Object.keys(constants).length) {
    lines.push("CONSTANTS");
    for (const [k, v] of Object.entries(constants)) lines.push(`  ${k} = ${tlaValue(v)}`);
  }
  for (const i of invariants) lines.push(`INVARIANT ${i}`);
  for (const p of properties) lines.push(`PROPERTY ${p}`);
  if (extra) lines.push(extra);
  return lines.join("\n") + "\n";
}

// Classifies TLC output from both supported message formats for temporal violations.
export function parseTlcClassification(out) {
  const ok = out.includes("Model checking completed. No error has been found.");
  const viol = out.match(/Error: Invariant (\S+) is violated/) || out.match(/Error: (Temporal properties were violated)/) || out.match(/Error: (Action property \S+ is violated)/)
    || out.match(/Error: (Temporal property \S+ was violated)\./);
  // Anything that is neither a clean pass nor a property violation is a
  // tooling/spec error and must never be mistaken for a counterexample.
  const broken = !ok && !viol;
  return { ok, violated: viol ? viol[1] : null, broken };
}

// Runs TLC once.  Returns { ok, violated, states, distinct, depth, seconds, out, dir }.
// `keep: true` leaves the temp directory (for -dump output) and returns it.
export function runTlc({ module, cfg, args = [], keep = false }) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "jods-tlc-"));
  for (const f of readdirSync(SPEC_DIR)) if (f.endsWith(".tla")) copyFileSync(path.join(SPEC_DIR, f), path.join(dir, f));
  writeFileSync(path.join(dir, "run.cfg"), cfg);
  const t0 = Date.now();
  let out = "";
  try {
    out = execFileSync(
      process.env.JAVA || "java",
      ["-XX:+UseParallelGC", "-XX:ActiveProcessorCount=2", "-cp", jar(), "tlc2.TLC",
        "-workers", process.env.TLC_WORKERS || "2", "-deadlock",
        "-metadir", path.join(dir, "states"), "-config", "run.cfg", ...args, `${module}.tla`],
      { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 28 }
    );
  } catch (err) {
    out = String(err.stdout || "") + String(err.stderr || "");
  }
  const seconds = (Date.now() - t0) / 1000;
  const { ok, violated, broken } = parseTlcClassification(out);
  const m = [...out.matchAll(/(\d+) states generated, (\d+) distinct states found/g)].pop();
  const d = out.match(/The depth of the complete state graph search is (\d+)/);
  const res = { ok, violated, broken, states: m ? +m[1] : null, distinct: m ? +m[2] : null, depth: d ? +d[1] : null, seconds, out, dir };
  if (!keep) rmSync(dir, { recursive: true, force: true });
  return res;
}

// The counterexample as a list of `act` values (specs here all carry `act`).
export function traceActs(out) {
  return [...out.matchAll(/\/\\ act = (<<.*>>)/g)].map((m) => m[1]);
}
