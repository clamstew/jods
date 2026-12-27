#!/usr/bin/env node
// Builds the package, measures it, and writes bench/sizes.json and the sizes in
// the Markdown pages:
//   node scripts/sizes/write.mjs
// With --check it writes no sizes, lists what is out of date and exits 1.
// With --no-build it measures the dist/ that is there.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { measureAll, readJson, root } from "./measure.mjs";
import { pages } from "./pages.mjs";
import { writePlaces } from "./text.mjs";

const JSON_FILE = "bench/sizes.json";
const check = process.argv.includes("--check");
const read = (path) => readFileSync(join(root, path), "utf8");

function savedSizes() {
  try {
    return readJson(JSON_FILE);
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

if (!process.argv.includes("--no-build")) {
  console.log("Building...");
  execFileSync("pnpm", ["build"], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
}

const { limits, sizes } = await measureAll();
const { measured, ...saved } = savedSizes();
const now = { version: readJson("package.json").version, ...sizes };
// The date changes only when something else does, so a second run changes nothing.
const same = JSON.stringify(saved) === JSON.stringify(now);
const { version, ...rest } = now;
const next = { measured: same ? measured : new Date().toISOString().slice(0, 10), version, ...rest };

const files = [[JSON_FILE, `${JSON.stringify(next, null, 2)}\n`]];
const broken = [];
const skipped = [];
for (const { path, places } of pages({ sizes: next, limits })) {
  try {
    let text = read(path);
    for (const place of places) {
      try {
        text = writePlaces(text, [place]);
      } catch (error) {
        // New measured entries can land before the docs table rows do (6.0 on
        // next). Skip a missing row so sizes.json still updates; other errors
        // still fail the run.
        if (/ is there 0 times, not once$/.test(error.message)) {
          skipped.push(`${path}: ${error.message}.`);
          continue;
        }
        throw error;
      }
    }
    files.push([path, text]);
  } catch (error) {
    broken.push(`${path}: ${error.message}.`);
  }
}
if (skipped.length) {
  console.warn(`${skipped.join("\n")}\nSkipped missing size rows (add them to the page, or its rule in scripts/sizes/pages.mjs).`);
}
if (broken.length) {
  console.error(`${broken.join("\n")}\nNothing was written. Fix the page, or its rule in scripts/sizes/pages.mjs.`);
  process.exit(1);
}

const old = files.filter(([path, text]) => {
  try {
    return read(path) !== text;
  } catch {
    return true;
  }
});
if (!check) for (const [path, text] of old) writeFileSync(join(root, path), text);

if (!old.length) console.log("All sizes are up to date.");
else {
  console.log(old.map(([path]) => `${check ? "Out of date" : "Wrote"}: ${path}`).join("\n"));
  if (check) {
    console.log("Run `node scripts/sizes/write.mjs`.");
    process.exitCode = 1;
  }
}
