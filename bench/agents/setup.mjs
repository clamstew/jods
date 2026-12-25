// Installs the packages of every version once. Runs copy them, so a run needs no network.
//   node bench/agents/setup.mjs
//   node bench/agents/setup.mjs svelte vue    only these
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { allVersions, cache, writeTemplate } from "./lib.mjs";

const wanted = process.argv.slice(2);
for (const version of wanted.length ? wanted : allVersions) {
  const folder = join(cache, version);
  rmSync(folder, { recursive: true, force: true });
  writeTemplate(version, folder);
  const npm = (...args) => execFileSync("npm", args, { cwd: folder, stdio: "pipe" });
  npm("install", "--no-audit", "--no-fund", "--ignore-scripts");
  // Not in the round: a finished small app with saving and undo. No other package brings one, see README.md.
  rmSync(join(folder, "node_modules/jods/USAGE.md"), { force: true });
  npm("run", "check");
  npm("run", "build");
  rmSync(join(folder, "dist"), { recursive: true });
  console.log(`${version}: installed, type-checked and built`);
}
