/**
 * Fills `size_gzip_b` and `loc` in bench/wc-history.json, the per-release
 * scorecard from https://github.com/clamstew/jods/issues/683.
 *
 *   node scripts/sizes/measure-wc.mjs --history          # every release from 6.0.0 not in the file yet
 *   node scripts/sizes/measure-wc.mjs --history 6.2.1    # measure these releases again
 *
 * Fixtures and pinned competitor versions are in bench/wc/. Each jods release
 * is installed from npm into a temporary folder. Runtime data already in the
 * file is kept.
 *
 * Size: esbuild bundles and minifies each fixture with the same settings for
 * every library, then zlib gzips the output at level 9. Stencil fixtures go
 * through the Stencil compiler first (dist-custom-elements, auto-define,
 * externalRuntime: false) and that output is bundled the same way.
 * A size is recorded only when that same bundle passes scripts/sizes/wc-check.mjs
 * in Chromium.
 *
 * Lines of code: see countLines().
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { checkFixture } from "./wc-check.mjs";
import { findLibraryRow, runtimeNotes, RUNTIME_NOTE, describeRuntime } from "../../bench/wc/history.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const benchDir = join(root, "bench/wc");
const historyFile = join(root, "bench/wc-history.json");
const manifest = JSON.parse(readFileSync(join(benchDir, "package.json"), "utf8"));

const FIXTURES = {
  counter: "One button and a count. Click increments.",
  app: "A small todo app: add, toggle, remove, filter, and a count shared by two elements.",
};

const BY_HAND = "No shared store in this package: the two elements share a module object and an EventTarget.";

const LIBRARIES = [
  { dir: "jods", name: "jods", pkg: "jods", entry: "jods + jods/element + jods/html", store: true, notes: "" },
  {
    dir: "lit",
    name: "Lit",
    pkg: "lit",
    entry: "lit + lit/directives/live.js",
    store: false,
    notes: `${BY_HAND} The app binds checkboxes with live(), the smaller of Lit's two fixes for a stale tick. Keyed rows with repeat() cost more.`,
  },
  {
    dir: "fast",
    name: "FAST Element",
    pkg: "@microsoft/fast-element",
    entry: "@microsoft/fast-element",
    store: false,
    notes: "The two elements share an instance of a plain class with observable properties.",
  },
  {
    dir: "hybrids",
    name: "Hybrids",
    pkg: "hybrids",
    entry: "hybrids",
    store: true,
    notes: "Only the app imports the Hybrids store. The counter keeps its count on the element.",
  },
  { dir: "atomico", name: "Atomico", pkg: "atomico", entry: "atomico + atomico/jsx-runtime", store: false, notes: BY_HAND },
  {
    dir: "stencil",
    name: "Stencil",
    pkg: "@stencil/core",
    entry: "@stencil/core",
    store: false,
    notes: `Compiled by Stencil (dist-custom-elements, auto-define-custom-elements, externalRuntime: false), then bundled with esbuild. ${BY_HAND}`,
  },
  {
    dir: "lume",
    name: "Lume Element",
    pkg: "@lume/element",
    entry: "@lume/element + solid-js + solid-js/html",
    store: false,
    notes: `Bundled with solid-js ${manifest.devDependencies["solid-js"]}. The two elements share Solid signals.`,
  },
  {
    dir: "web-component-base",
    name: "Web Component Base",
    pkg: "web-component-base",
    entry: "web-component-base",
    store: false,
    notes: `${BY_HAND} Rows have no keys, so the app resets a ticked checkbox before it updates the list.`,
  },
];

// The same settings for every library. target es2022 keeps native class fields.
const ESBUILD = {
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  define: { "process.env.NODE_ENV": '"production"' },
  jsx: "automatic",
  write: false,
  logLevel: "error",
};

function run(cmd, args, cwd = root) {
  const result = spawnSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed:\n${result.stderr}\n${result.stdout}`);
  return result.stdout;
}

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const installedVersion = (dir, pkg) => readJson(join(dir, "node_modules", pkg, "package.json")).version;
const firstLine = (error) => String(error.message).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 2).join(" ").slice(0, 200);

/** A fixture is one file, `<fixture>.*`, or a folder, `<fixture>/`. */
function sourcesOf(dir, fixture) {
  const folder = join(benchDir, dir, fixture);
  if (existsSync(folder)) return readdirSync(folder).sort().map((name) => join(folder, name));
  return readdirSync(join(benchDir, dir))
    .filter((name) => basename(name, extname(name)) === fixture)
    .map((name) => join(benchDir, dir, name));
}

/**
 * Counting rule for `loc`:
 * 1. Format the file with Prettier defaults (no config file).
 * 2. Remove every JavaScript comment that Prettier's parser found. The line
 *    breaks inside a comment stay.
 * 3. Count the lines that still have something other than white space. A line
 *    with code and a trailing comment counts, and so do markup lines inside
 *    templates and lines that hold only a bracket.
 * The result is the sum over all source files of the fixture.
 */
async function countLines(prettier, file) {
  const formatted = await prettier.format(readFileSync(file, "utf8"), { filepath: file });
  const { ast } = await prettier.__debug.parse(formatted, { filepath: file });
  let code = formatted;
  for (const comment of ast.comments) {
    const blank = code.slice(comment.start, comment.end).replace(/[^\n]/g, " ");
    code = code.slice(0, comment.start) + blank + code.slice(comment.end);
  }
  return code.split("\n").filter((line) => line.trim()).length;
}

function compileStencil(work, fixture, sources) {
  const dir = join(work, `stencil-${fixture}`);
  mkdirSync(join(dir, "src"), { recursive: true });
  symlinkSync(join(benchDir, "node_modules"), join(dir, "node_modules"), "junction");
  for (const file of sources) cpSync(file, join(dir, "src", basename(file)));
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ name: "wc-stencil", version: "0.0.0", private: true, dependencies: { "@stencil/core": installedVersion(benchDir, "@stencil/core") } })
  );
  writeFileSync(
    join(dir, "stencil.config.ts"),
    `import { Config } from "@stencil/core";
export const config: Config = {
  namespace: "scorecard",
  outputTargets: [{
    type: "dist-custom-elements",
    customElementsExportBehavior: "auto-define-custom-elements",
    externalRuntime: false,
    generateTypeDeclarations: false,
  }],
};
`
  );
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        allowSyntheticDefaultImports: true,
        experimentalDecorators: true,
        lib: ["dom", "es2017"],
        moduleResolution: "node",
        module: "esnext",
        target: "es2017",
        jsx: "react",
        jsxFactory: "h",
        jsxFragmentFactory: "Fragment",
      },
      include: ["src"],
    })
  );
  run(process.execPath, [join(benchDir, "node_modules/@stencil/core/bin/stencil"), "build"], dir);
  const components = sources.filter((file) => file.endsWith(".tsx")).map((file) => readFileSync(file, "utf8").match(/tag: "([^"]+)"/)[1]);
  const entry = join(dir, "entry.js");
  writeFileSync(entry, components.map((name) => `import "./dist/components/${name}.js";\n`).join(""));
  return entry;
}

async function measureLibrary(tools, lib, dir) {
  const { esbuild, prettier, browser, work } = tools;
  const size = {};
  const loc = {};
  const missing = [];
  for (const fixture of Object.keys(FIXTURES)) {
    const sources = sourcesOf(lib.dir, fixture);
    loc[fixture] = 0;
    for (const file of sources) loc[fixture] += await countLines(prettier, file);
    size[fixture] = null;
    try {
      let entry;
      if (lib.dir === "stencil") entry = compileStencil(work, fixture, sources);
      else {
        // Build outside the repository, so "jods" is the installed release and not this checkout.
        entry = join(dir, `${lib.dir}-${basename(sources[0])}`);
        cpSync(sources[0], entry);
      }
      const { outputFiles } = await esbuild.build({ ...ESBUILD, entryPoints: [entry], absWorkingDir: dirname(entry) });
      await checkFixture(browser, fixture, outputFiles[0].text);
      size[fixture] = gzipSync(outputFiles[0].contents, { level: 9 }).length;
    } catch (error) {
      console.error(`${lib.name} ${fixture}: ${error.message}`);
      missing.push({ field: `size_gzip_b.${fixture}`, reason: firstLine(error) });
    }
  }
  return { size, loc, missing };
}

function toRow(lib, version, { size, loc, missing }, before, beforeRelease) {
  const measured = before && before.version === version && before.runtime?.runs != null;
  return {
    name: lib.name,
    version,
    entry: lib.entry,
    includes_store: lib.store,
    size_gzip_b: size,
    loc,
    runtime: measured
      ? before.runtime
      : {
          create_1k_ms: null,
          update_1k_ms: null,
          runs: null,
          stat: "median",
          env: { browser: null, os: null, cpu: null, cpu_throttle: null, headless: null },
        },
    not_measured: [
      ...missing,
      ...(measured
        ? before.not_measured.filter((item) => item.field.startsWith("runtime"))
        : [{ field: "runtime", reason: "runtime benchmark not recorded for this release" }]),
    ],
    notes: measured
      ? [lib.notes, runtimeNotes(before.notes) || RUNTIME_NOTE + describeRuntime(before, beforeRelease)].filter(Boolean).join(" ")
      : lib.notes,
  };
}

const compareVersions = (a, b) => a.localeCompare(b, "en", { numeric: true });

function commitOf(version) {
  const tag = spawnSync("git", ["rev-parse", "--verify", "--quiet", `v${version}^{commit}`], { cwd: root, encoding: "utf8" });
  const sha = tag.status === 0 ? tag.stdout.trim() : run("npm", ["view", `jods@${version}`, "gitHead"]).trim();
  if (!sha) throw new Error(`No git tag or npm gitHead for jods@${version}`);
  return sha.slice(0, 8);
}

function project(dir, name) {
  mkdirSync(dir);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name, private: true, type: "module", packageManager: manifest.packageManager }));
  return dir;
}

export async function measureHistory(requested) {
  for (const [pkg, version] of Object.entries(manifest.devDependencies)) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`${pkg} must be pinned to an exact version`);
  }
  run("pnpm", ["install", "--frozen-lockfile", "--ignore-workspace"], benchDir);
  const require = createRequire(join(benchDir, "package.json"));

  const history = existsSync(historyFile) ? readJson(historyFile) : { schema_version: 1, fixtures: FIXTURES, releases: [] };
  const known = new Map(history.releases.map((release) => [release.jods_version, release]));
  const versions = requested.length
    ? requested
    : JSON.parse(run("npm", ["view", "jods", "versions", "--json"])).filter(
        (v) => /^\d+\.\d+\.\d+$/.test(v) && compareVersions(v, "6.0.0") >= 0 && !known.has(v)
      );
  if (!versions.length) {
    console.log("bench/wc-history.json has every published release. Name a version to measure it again.");
    return;
  }

  const browser = await require("playwright-core").chromium.launch();
  const work = mkdtempSync(join(tmpdir(), "jods-wc-history-"));
  try {
    const tools = { esbuild: require("esbuild"), prettier: require("prettier"), browser, work };
    const [jods, ...others] = LIBRARIES;

    const shared = project(join(work, "others"), "wc-others");
    symlinkSync(join(benchDir, "node_modules"), join(shared, "node_modules"), "junction");
    const results = [];
    for (const lib of others) {
      const result = await measureLibrary(tools, lib, shared);
      // A broken competitor fixture is a bug here, so stop before writing.
      if (result.missing.length) throw new Error(`${lib.name} could not be measured`);
      results.push([lib, result]);
    }

    for (const version of versions) {
      const before = known.get(version);
      const previous = (lib) => findLibraryRow(before?.libraries ?? [], lib);
      const dir = project(join(work, `jods-${version}`), "wc-jods");
      let result;
      try {
        run("pnpm", ["add", "--ignore-workspace", `jods@${version}`], dir);
        result = await measureLibrary(tools, jods, dir);
      } catch (error) {
        console.error(error.message);
        const none = { counter: null, app: null };
        result = {
          size: none,
          loc: none,
          missing: ["size_gzip_b", "loc"].flatMap((key) =>
            Object.keys(FIXTURES).map((fixture) => ({ field: `${key}.${fixture}`, reason: firstLine(error) }))
          ),
        };
      }
      const libraries = [
        toRow(jods, version, result, previous(jods), before),
        ...results.map(([lib, r]) => toRow(lib, installedVersion(benchDir, lib.pkg), r, previous(lib), before)),
      ];
      const used = new Set(libraries.map((lib) => {
        const prev = previous(lib);
        return prev && (prev.version === lib.version || prev.runtime?.runs == null) ? prev : null;
      }).filter(Boolean));
      const extra = (before?.libraries ?? []).filter((row) => !used.has(row));
      known.set(version, {
        jods_version: version,
        jods_commit: commitOf(version),
        measured_at: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
        tools: {
          node: process.versions.node,
          pnpm: manifest.packageManager.split("@")[1],
          bundler: `esbuild ${tools.esbuild.version}`,
          minifier: "esbuild",
          gzip: "zlib level 9",
          browser: before?.tools.browser ?? `chromium ${browser.version()} (playwright ${installedVersion(benchDir, "playwright-core")})`,
        },
        libraries: [...libraries, ...extra],
      });
      console.log(`jods ${version}: counter ${result.size.counter} B, app ${result.size.app} B`);
    }

    history.releases = [...known.values()].sort((a, b) => compareVersions(a.jods_version, b.jods_version));
    writeFileSync(historyFile, JSON.stringify(history, null, 2) + "\n");
    console.log("Wrote bench/wc-history.json");
  } finally {
    await browser.close();
    rmSync(work, { recursive: true, force: true });
  }
}
