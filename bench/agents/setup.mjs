// Installs the packages of every version once. Runs copy them, so a run needs no network.
//   node bench/agents/setup.mjs
//   node bench/agents/setup.mjs svelte vue           only these
//   node bench/agents/setup.mjs --page <jods.tgz>    only jods-npm and jods-page, see README.md
//   node bench/agents/setup.mjs --round <jods.tgz>   only jods-without and jods-with, see README.md
//   node bench/agents/setup.mjs --look <jods.tgz>    only the two of one-look/README.md
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { allVersions, cache, lookVersions, pageVersions, proofVersions, roundVersions, writeTemplate } from "./lib.mjs";

const pair = { "--page": pageVersions, "--round": roundVersions, "--look": lookVersions }[process.argv[2]];
const packed = pair && resolve(process.argv[3]);

const wanted = process.argv.slice(2);

for (const version of pair ?? (wanted.length ? wanted : [...allVersions, ...proofVersions])) {
  const folder = join(cache, version);
  rmSync(folder, { recursive: true, force: true });
  writeTemplate(version, folder);
  const npm = (...args) => execFileSync("npm", args, { cwd: folder, stdio: "pipe" });
  npm("install", "--no-audit", "--no-fund", "--ignore-scripts");
  const jods = join(folder, "node_modules/jods");
  if (version === pair?.[1]) {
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
