// Builds one app, runs the hidden tests on it and measures it. Used by score.mjs and prove.mjs.
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { delimiter, dirname, extname, join, relative } from "node:path";
import { gzipSync } from "node:zlib";
import {
  cache, checkCommand, here, hiddenFolder, newTasks, ownBuild, readJson, tasks, writeTaskFiles, writeTemplate,
} from "./lib.mjs";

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
  // Failed tests print the text of the page. With the normal limit of 1 MB, node stops the tests of a long page.
  return spawnSync(all[0], all.slice(1), { encoding: "utf8", maxBuffer: Infinity, ...options });
}

const filesIn = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

/**
 * Lines that are not empty, all characters without indentation, and tokens: words and signs,
 * which is close to what a model has to read and does not depend on how lines are broken.
 */
const tokensOf = (text) => text.match(/\w+|[^\w\s]/g)?.length ?? 0;
const linesOf = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean);

/** Code that the builder has put next to src/, for example into lib/. Files of the template count only for what was added. */
function codeOutsideSrc(folder, version) {
  const given = hiddenFolder("given-");
  const all = [...tasks, ...newTasks];
  try {
    for (const task of all) {
      writeTemplate(version, join(given, task));
      writeTaskFiles(version, task, join(given, task));
    }
    const known = (path) =>
      all
        .map((task) => join(given, task, path))
        .filter(existsSync)
        .map((file) => readFileSync(file, "utf8"));
    return readdirSync(folder, { withFileTypes: true })
      .filter(({ name }) => !["src", "dist", "node_modules", ".angular"].includes(name))
      .flatMap((entry) => (entry.isDirectory() ? filesIn(join(folder, entry.name)) : [join(folder, entry.name)]))
      .filter((file) => /\.[cm]?[jt]sx?$/.test(file))
      .map((file) => ({ path: relative(folder, file), text: readFileSync(file, "utf8") }))
      .filter(({ path, text }) => !known(path).includes(text))
      .map(({ path, text }) => {
        const more = (count) => Math.max(0, count(text) - Math.max(0, ...known(path).map(count)));
        return { path, lines: more((t) => linesOf(t).length), tokens: more((t) => tokensOf(linesOf(t).join("\n"))) };
      });
  } finally {
    rmSync(given, { recursive: true, force: true });
  }
}

export function measureSource(folder) {
  const count = { codeLines: 0, codeChars: 0, codeTokens: 0, cssLines: 0 };
  for (const file of filesIn(join(folder, "src"))) {
    const lines = linesOf(readFileSync(file, "utf8"));
    if (/\.[cm]?[jt]sx?$/.test(file)) {
      count.codeLines += lines.length;
      count.codeChars += lines.join("\n").length;
      count.codeTokens += tokensOf(lines.join("\n"));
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
  const out = hiddenFolder("check-");
  const own = ownBuild(version); // Angular
  const dist = own ? join(folder, own.dist) : join(out, "dist");
  const bin = (name) => join(folder, "node_modules/.bin", name);
  try {
    const [checker, ...options] = checkCommand(version);
    const svelte = checker === "svelte-check";
    const types = run(bin(checker), [...options, ...(svelte ? ["--output", "machine", "--threshold", "error"] : ["--pretty", "false"])], { cwd: folder });
    const found = types.stdout.replace(/\x1b\[[\d;]*m/g, ""); // ngc always writes in colour
    const typeErrors = (found.match(svelte ? /^\d+ ERROR /gm : /error (?:TS-?|NG)\d+/g) ?? []).length;
    if (types.status && !typeErrors) throw new Error(`The type check did not work:\n${types.stdout}${types.stderr}`);
    if (own) rmSync(join(folder, "dist"), { recursive: true, force: true });
    const [builder, ...parts] = own ? own.build.split(" ") : ["vite", "build", "--outDir", dist, "--emptyOutDir"];
    const build = run(bin(builder), parts, { cwd: folder });
    const wanted = readJson(join(cache, version, "package.json"));
    const got = readJson(join(folder, "package.json"));
    const source = measureSource(folder);
    const extra = codeOutsideSrc(folder, version);
    for (const { lines, tokens } of extra) {
      source.codeLines += lines;
      source.codeTokens += tokens;
    }
    const result = {
      ...source,
      outsideSrc: extra.map(({ path }) => path),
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
          PWTEST_CACHE_DIR: join(out, "compiled"), // or the tests stay in /tmp, where a builder could read them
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
