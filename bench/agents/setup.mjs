// Installs the packages of every version once. Runs copy them, so a run needs no network.
//   node bench/agents/setup.mjs
//   node bench/agents/setup.mjs svelte vue           only these
//   node bench/agents/setup.mjs --page <jods.tgz>    only jods-npm and jods-page, see README.md
//   node bench/agents/setup.mjs --round 2 <jods.tgz>  only the two of round 2, see README.md
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
  // jods 8 is on no registry: JODS_EIGHT is the file that `pnpm pack` made
  const eight = version === "jods-eight" || version === "jods-one", own = join(folder, "package.json"), said = readFileSync(own, "utf8");
  if (eight) writeFileSync(own, said.replace('"jods": "8.0.0"', `"jods": "file:${resolve(process.env.JODS_EIGHT)}"`));
  npm("install", "--no-audit", "--no-fund", "--ignore-scripts");
  writeFileSync(own, said);
  const jods = join(folder, "node_modules/jods");
  if (pair && version === pair[1]) {
    // The same package, with the files that are tested.
    rmSync(jods, { recursive: true });
    mkdirSync(jods);
    execFileSync("tar", ["xzf", packed, "-C", jods, "--strip-components=1"]);
  }
  // The guide says 8.0. In round 8 the package said 7.0.0, so builders did not trust the guide, and looked up all of it
  if (eight) {
    const file = join(jods, "package.json");
    writeFileSync(file, readFileSync(file, "utf8").replace(/"version": "[^"]*"/, '"version": "8.0.0"'));
  }
  if (version === "jods-one") execFileSync(process.execPath, [join(here, "../../experiments/eight/one/one.mjs"), jods]);
  // jods 7.0.0 with more text in the types, and the same code
  if (version === "jods-told") {
    const tell = (file, from, to) => {
      const path = join(jods, "dist", file), text = readFileSync(path, "utf8");
      if (text.split(from).length !== 2) stop(`${file} has changed`);
      writeFileSync(path, text.replace(from, () => to));
    };
    tell("live.d.ts", " * What should not be saved goes", " * Nothing has to be caught. Damaged data is skipped, and the page begins with the first values. What was saved with another shape is\n * taken as it is: look whether a list is a list. When the device is full or does not allow it, all goes on without saving.\n *\n * What should not be saved goes");
    tell("history.d.ts", " * pause of a second or another write.", " * pause of a second or another write. To make one step of all that is typed until a field is left: keep it in\n * a store of its own while it is typed, and write it on `blur`.");
  }
  // Not in the round: a finished small app with saving and undo. No other package brings one, see README.md.
  if (!pair) rmSync(join(jods, "USAGE.md"), { force: true });
  npm("run", "check");
  npm("run", "build");
  rmSync(join(folder, "dist"), { recursive: true });
  console.log(`${version}: installed, type-checked and built`);
}
