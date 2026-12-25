// Installs the packages of every version once. Runs copy them, so a run needs no network.
//   node bench/agents/setup.mjs
//   node bench/agents/setup.mjs svelte vue    only these
//   node bench/agents/setup.mjs --page <jods.tgz>   only jods-npm and jods-page, see README.md
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { allVersions, cache, pageVersions, proofVersions, writeTemplate } from "./lib.mjs";

const page = process.argv[2] === "--page";
const packed = page && resolve(process.argv[3]);

const wanted = page ? [] : process.argv.slice(2);

for (const version of page ? pageVersions : wanted.length ? wanted : [...allVersions, ...proofVersions]) {
  const folder = join(cache, version);
  rmSync(folder, { recursive: true, force: true });
  writeTemplate(version, folder);
  const npm = (...args) => execFileSync("npm", args, { cwd: folder, stdio: "pipe" });
  npm("install", "--no-audit", "--no-fund", "--ignore-scripts");
  const jods = join(folder, "node_modules/jods");
  if (version === "jods-page") {
    // The same package, with the files that are tested.
    rmSync(jods, { recursive: true });
    mkdirSync(jods);
    execFileSync("tar", ["xzf", packed, "-C", jods, "--strip-components=1"]);
  }
  // Not in the round: a finished small app with saving and undo. No other package brings one, see README.md.
  if (!page) rmSync(join(jods, "USAGE.md"), { force: true });
  npm("run", "check");
  npm("run", "build");
  rmSync(join(folder, "dist"), { recursive: true });
  console.log(`${version}: installed, type-checked and built`);
}
