#!/usr/bin/env node
// Compare this checkout with another commit, using random programs.
//
//   pnpm fuzz [seconds=60] [base=origin/main] [seed] [fuzz.mjs options]
//   pnpm fuzz [seconds=60] --dev    the published build against the development build
import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const args = process.argv.slice(2);
const first = args.findIndex((a) => a.startsWith("--"));
const [seconds = "60", base = "origin/main", seed = String(Date.now() % 1e9)] =
  first < 0 ? args : args.slice(0, first);
const options = first < 0 ? [] : args.slice(first);
const dev = options.includes("--dev");

if (!(+seconds > 0)) {
  console.error(`seconds must be a number above 0, not "${seconds}"`);
  process.exit(2);
}
// Ctrl-C stops the running step; this script then cleans up as usual
process.on("SIGINT", () => {});

const work = mkdtempSync(path.join(tmpdir(), "jods-fuzz-"));
const old = path.join(work, "old");
// Node 18 needs this to load the builds as ES modules
writeFileSync(path.join(work, "package.json"), '{"type":"module"}');

function run(
  command,
  commandArgs,
  cwd = root,
  stdio = ["ignore", "ignore", "inherit"],
) {
  const { status, error } = spawnSync(command, commandArgs, { cwd, stdio });
  if (error || status !== 0)
    throw new Error(`${command} ${commandArgs[0]} failed`);
}
const vite = path.join(root, "node_modules/vite/bin/vite.js");
const build = (cwd, name) =>
  run(
    process.execPath,
    [vite, "build", "--outDir", path.join(work, name), "--emptyOutDir"],
    cwd,
  );

/** old-dist is this checkout as published, new-dist loads its development files. */
function buildDev() {
  const [published, devDist] = ["old-dist", "new-dist"].map((name) =>
    path.join(work, name),
  );
  run("pnpm", ["build"]);
  cpSync(path.join(root, "dist"), published, { recursive: true });
  cpSync(published, devDist, { recursive: true });
  renameSync(path.join(devDist, "index.js"), path.join(devDist, "core.js"));
  for (const [from, to] of [
    ["index.dev.js", "index.js"],
    ["element.dev.js", "element.js"],
  ])
    writeFileSync(
      path.join(devDist, to),
      readFileSync(path.join(devDist, from), "utf8").replaceAll(
        '"./index.js"',
        '"./core.js"',
      ),
    );
}

let status = 2;
try {
  if (dev) buildDev();
  else {
    run("git", ["worktree", "add", "--detach", old, base]);
    symlinkSync(
      path.join(root, "node_modules"),
      path.join(old, "node_modules"),
    );
    build(old, "old-dist");
    build(root, "new-dist");
  }
  const out = path.join(work, "repros");
  const fuzz = path.join(root, "scripts/fuzz/fuzz.mjs");
  const fuzzArgs = [
    path.join(work, "old-dist"),
    path.join(work, "new-dist"),
    seconds,
    seed,
  ];
  status =
    spawnSync(process.execPath, [fuzz, ...fuzzArgs, "--out", out, ...options], {
      stdio: "inherit",
    }).status ?? 2;
} catch (err) {
  console.error(err.message);
} finally {
  if (!dev)
    spawnSync("git", ["worktree", "remove", "--force", old], { cwd: root });
  // Keep the builds after a difference: the repro command needs them.
  if (status === 1) console.log(`Builds kept in ${work}`);
  else rmSync(work, { recursive: true, force: true });
}
process.exit(status);
