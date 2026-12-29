// Portable path resolution shared by all checkers.
//
// Layout assumptions:
//   - This file lives in <formal>/checkers/, so the formal directory is its parent.
//   - When <formal>/ is committed as clamstew/jods/formal/, the repository root is
//     the parent of <formal>/ and the built library is ../../dist/index.js relative
//     to this file.
//   - When the formal directory lives elsewhere (for example a standalone working
//     copy checked against a separate clone), set JODS_REPO_ROOT to the jods
//     repository root that contains the built dist/.
//
// Environment variables:
//   JODS_REPO_ROOT   optional; jods repository root (defaults to the parent of formal/)
//   TLA2TOOLS_JAR    optional; path to tla2tools.jar
//   JAVA             optional; java executable (defaults to a bundled
//                    <formal>/tools/jre/bin/java if present, otherwise "java" on PATH)
import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const CHECKERS_DIR = path.dirname(fileURLToPath(import.meta.url));
export const FORMAL_ROOT = path.resolve(CHECKERS_DIR, "..");
export const TLA_DIR = path.join(FORMAL_ROOT, "tla");
export const RESULTS_DIR = path.join(FORMAL_ROOT, "results");

function resolveRepoRoot() {
  if (process.env.JODS_REPO_ROOT) return path.resolve(process.env.JODS_REPO_ROOT);
  return path.resolve(FORMAL_ROOT, "..");
}

export const REPO_ROOT = resolveRepoRoot();

function distUrl(name) {
  const file = path.join(REPO_ROOT, "dist", name);
  if (!existsSync(file)) {
    throw new Error(
      `Cannot find ${file}. Build jods first (pnpm install && pnpm build) in the repository root, ` +
        "or point JODS_REPO_ROOT at a built jods checkout."
    );
  }
  return pathToFileURL(file).href;
}

// Lazy: resolved on first call, so importing paths.mjs (e.g. from run-all.mjs,
// which only runs TLC) does not require a built dist/.
export function JODS_INDEX_URL() {
  return distUrl("index.js");
}
export function JODS_HISTORY_URL() {
  return distUrl("history.js");
}
export function JODS_BATCH_URL() {
  return distUrl("batch.js");
}
export function JODS_PERSIST_URL() {
  return distUrl("persist.js");
}
export function JODS_PERSIST_LOCAL_URL() {
  return distUrl("persist-local.js");
}
export function JODS_DIFF_URL() {
  return distUrl("diff.js");
}

export function resolveTla2toolsJar() {
  const candidates = [];
  if (process.env.TLA2TOOLS_JAR) candidates.push(path.resolve(process.env.TLA2TOOLS_JAR));
  candidates.push(path.join(FORMAL_ROOT, "tools", "tla2tools.jar"));
  candidates.push(path.join(REPO_ROOT, "formal", "tools", "tla2tools.jar"));
  candidates.push(path.join(REPO_ROOT, "tools", "tla2tools.jar"));
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error(
    "Cannot find tla2tools.jar. Set TLA2TOOLS_JAR=/path/to/tla2tools.jar or place it at formal/tools/tla2tools.jar. Tried:\n  " +
      candidates.join("\n  ")
  );
}

export function resolveJava() {
  if (process.env.JAVA) return process.env.JAVA;
  for (const c of [
    path.join(FORMAL_ROOT, "tools", "jre", "bin", "java"),
    path.join(REPO_ROOT, "formal", "tools", "jre", "bin", "java"),
  ]) {
    if (existsSync(c)) return c;
  }
  return "java";
}

export function resultsFile(name) {
  mkdirSync(RESULTS_DIR, { recursive: true });
  return path.join(RESULTS_DIR, name);
}
