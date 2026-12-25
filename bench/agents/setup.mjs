// Installs the packages of every version once. Runs copy them, so a run needs no network.
//   node bench/agents/setup.mjs
//   node bench/agents/setup.mjs svelte vue           only these
//   node bench/agents/setup.mjs --page <jods.tgz>    only jods-npm and jods-page, see README.md
//   node bench/agents/setup.mjs --round 2 <jods.tgz>  only the two of round 2, see README.md
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { allVersions, apps, cache, here, pageVersions, proofVersions, readRound, work, writeTemplate } from "./lib.mjs";

const stop = (text) => (console.error(text), process.exit(1));

// Builders can read files outside of their folder, so nothing may lie around that tells them more than the task.
mkdirSync(apps, { recursive: true });
for (const folder of new Set([tmpdir(), "/tmp"])) {
  for (const name of existsSync(folder) ? readdirSync(folder) : [])
    if (name.startsWith("playwright-transform-cache")) stop(`Delete ${join(folder, name)} first. It has compiled tests, and builders could read them.`);
}
for (let above = apps; above !== dirname(above); above = dirname(above)) {
  const found = [".git", "package.json", "CLAUDE.md", "AGENTS.md"].find((name) => existsSync(join(above, name)));
  if (found || [here, work].some((path) => path === above || (above === apps && path.startsWith(`${apps}/`))))
    stop(`Builders would find ${found ?? "our files"} in or above ${apps}. Set AGENT_BENCH_APPS to another folder.`);
}

const wanted = process.argv.slice(2);
const round = wanted[0] === "--round" && readRound(wanted[1]);
const pair = round ? round.versions : wanted[0] === "--page" && pageVersions;
const packed = pair && resolve(wanted.at(-1));
if (round) {
  const sha256 = createHash("sha256").update(readFileSync(packed)).digest("hex");
  if (sha256 !== round.packed.sha256) stop(`${packed} is not the file in the plan. Its sha256 is ${sha256}.`);
}

for (const version of pair || (wanted.length ? wanted : [...allVersions, ...proofVersions])) {
  const folder = join(cache, version);
  rmSync(folder, { recursive: true, force: true });
  writeTemplate(version, folder);
  const npm = (...args) => execFileSync("npm", args, { cwd: folder, stdio: "pipe" });
  npm("install", "--no-audit", "--no-fund", "--ignore-scripts");
  const jods = join(folder, "node_modules/jods");
  if (pair && version === pair[1]) {
    // The same package, with the files that are tested.
    rmSync(jods, { recursive: true });
    mkdirSync(jods);
    execFileSync("tar", ["xzf", packed, "-C", jods, "--strip-components=1"]);
  }
  // Not in the round: a finished small app with saving and undo. No other package brings one, see README.md.
  if (!pair) rmSync(join(jods, "USAGE.md"), { force: true });
  npm("run", "check");
  npm("run", "build");
  rmSync(join(folder, "dist"), { recursive: true });
  console.log(`${version}: installed, type-checked and built`);
}
