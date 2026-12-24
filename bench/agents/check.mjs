// Builds one app, runs the hidden tests on it and measures it. Used by score.mjs and prove.mjs.
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, extname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { cache, here, readJson } from "./lib.mjs";

// Playwright is not a dependency of this repository. A global one is found too.
function findPlaywright() {
  const globalRoot = execFileSync("npm", ["root", "-g"], { encoding: "utf8" }).trim();
  const paths = [here, ...(process.env.NODE_PATH ?? "").split(delimiter), globalRoot].filter(Boolean);
  return dirname(createRequire(import.meta.url).resolve("playwright/package.json", { paths }));
}

/** AGENT_BENCH_RUN can name a script that waits until the machine has room, and then runs the command. */
function run(command, args, options) {
  const wait = process.env.AGENT_BENCH_RUN;
  const all = wait ? [wait, command, ...args] : [command, ...args];
  return spawnSync(all[0], all.slice(1), { encoding: "utf8", ...options });
}

const filesIn = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

/**
 * Lines that are not empty, all characters without indentation, and tokens: words and signs,
 * which is close to what a model has to read and does not depend on how lines are broken.
 */
export function measureSource(folder) {
  const count = { codeLines: 0, codeChars: 0, codeTokens: 0, cssLines: 0 };
  for (const file of filesIn(join(folder, "src"))) {
    const lines = readFileSync(file, "utf8").split("\n").map((line) => line.trim()).filter(Boolean);
    if (/\.[cm]?[jt]sx?$/.test(file)) {
      count.codeLines += lines.length;
      count.codeChars += lines.join("\n").length;
      count.codeTokens += lines.join("\n").match(/\w+|[^\w\s]/g)?.length ?? 0;
    } else if (extname(file) === ".css") count.cssLines += lines.length;
  }
  return count;
}

const gzip = (dist, extension) =>
  filesIn(dist)
    .filter((file) => file.endsWith(extension))
    .reduce((sum, file) => sum + gzipSync(readFileSync(file)).length, 0);

/** Every test with its result, from the report of Playwright. */
function readTests(report) {
  const found = [];
  const walk = (suite, file) => {
    for (const spec of suite.specs ?? []) {
      const { results, status } = spec.tests[0];
      const error = results.at(-1)?.error?.message ?? "";
      found.push({
        name: spec.title,
        group: file.includes("followup") ? "followup" : "task",
        passed: spec.ok,
        ...(status === "flaky" ? { secondTry: true } : {}),
        // eslint-disable-next-line no-control-regex
        ...(spec.ok ? {} : { error: error.replace(/\u001b\[\d+m/g, "").slice(0, 400) }),
      });
    }
    for (const child of suite.suites ?? []) walk(child, child.file ?? file);
  };
  for (const suite of report.suites) walk(suite, suite.file);
  return found;
}

/**
 * @param folder the app
 * @param specs  names of test files, such as ["packing", "packing-followup"]
 */
export function check(folder, version, specs) {
  const out = mkdtempSync(join(tmpdir(), "check-"));
  const dist = join(out, "dist");
  const bin = (name) => join(folder, "node_modules/.bin", name);
  try {
    const types = run(bin("tsc"), ["--noEmit", "--pretty", "false"], { cwd: folder });
    const typeErrors = (types.stdout.match(/error TS\d+/g) ?? []).length;
    const build = run(bin("vite"), ["build", "--outDir", dist, "--emptyOutDir"], { cwd: folder });
    const wanted = readJson(join(cache, version, "package.json"));
    const got = readJson(join(folder, "package.json"));
    const result = {
      ...measureSource(folder),
      typeErrors,
      addedPackages: Object.keys({ ...got.dependencies, ...got.devDependencies }).filter(
        (name) => !(name in { ...wanted.dependencies, ...wanted.devDependencies })
      ),
    };
    // An app that does not build is an empty page, so it fails the tests as a user would see it.
    const built = build.status === 0 && existsSync(join(dist, "index.html"));
    if (!built) result.buildError = (build.stderr || build.stdout).slice(-600);

    const report = join(out, "report.json");
    const consoleFile = join(out, "console.jsonl");
    const playwright = findPlaywright();
    const test = run(
      process.execPath,
      [join(playwright, "cli.js"), "test", "--config", join(here, "tests/playwright.config.js")],
      {
        env: {
          ...process.env,
          NODE_PATH: dirname(playwright),
          APP_DIST: dist,
          APP_SPECS: specs.join(","),
          APP_REPORT: report,
          APP_CONSOLE: consoleFile,
          APP_OUTPUT: join(out, "output"),
        },
      }
    );
    if (!existsSync(report)) throw new Error(`The tests did not run:\n${test.stdout}${test.stderr}`);
    const tests = readTests(readJson(report));
    if (!tests.length) throw new Error(`No tests found:\n${test.stdout}${test.stderr}`);

    const errors = existsSync(consoleFile)
      ? readFileSync(consoleFile, "utf8").trim().split("\n").map((line) => JSON.parse(line))
      : [];
    // With a full or damaged storage, an app may well write to the console.
    const normal = errors.filter(({ test }) => !/storage|saved list|was saved|saving fails/.test(test));
    return {
      ...result,
      jsGzip: built ? gzip(dist, ".js") : null,
      cssGzip: built ? gzip(dist, ".css") : null,
      consoleErrors: normal.length,
      consoleMessages: [...new Set(errors.map(({ text }) => text))].slice(0, 10),
      passed: tests.filter((test) => test.passed).length,
      total: tests.length,
      secondTry: tests.filter((test) => test.secondTry).length,
      missedRepaints: tests.filter((test) => !test.passed && test.name.includes("[repaint]")).length,
      tests,
    };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
