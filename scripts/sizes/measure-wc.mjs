#!/usr/bin/env node
/**
 * Measures fixture size (minified + gzip) and LOC for Web Component libraries.
 *
 * Fixtures live under bench/wc/<lib>/ and implement the same behaviors defined
 * in bench/wc-history.json (see GitHub issue #683):
 *   - counter: one button and a count; click increments
 *   - app: todo list with add/toggle/remove/filter and a count shared by two elements
 *
 * Size method:
 *   esbuild bundle + minify, then zlib gzip level 9.
 *   Stencil uses its real compiler (dist-custom-elements, externalRuntime: false);
 *   the compiled output is then measured the same way.
 *
 * LOC rule:
 *   Count non-blank, non-comment lines in the fixture source files as written
 *   (Prettier-default style: 2-space indent, double quotes, semicolons).
 *   Line comments (//) and block comments (slash-star) are stripped before counting.
 *   Blank lines do not count. Text inside template literals counts as code.
 *
 * Usage:
 *   pnpm size:wc                         # print JSON and write bench/wc-history.json
 *   node scripts/sizes/measure-wc.mjs --stdout
 *
 * Competitors install into a throwaway directory. Exact versions are also pinned
 * in root package.json devDependencies (not published; package "files" is dist-only).
 */
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  readdirSync,
  cpSync,
  existsSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, extname, basename, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const fixturesRoot = join(root, "bench/wc");
const historyPath = join(root, "bench/wc-history.json");
const writeOut = !process.argv.includes("--stdout");
const startDir = process.cwd();

const PACKAGE_MANAGER = "pnpm@10.11.0";

/** Exact competitor versions (also pinned in package.json devDependencies). */
const PINS = {
  lit: "3.3.3",
  "@microsoft/fast-element": "3.1.4",
  hybrids: "9.2.3",
  atomico: "2.2.0",
  "@lume/element": "0.17.1",
  "solid-js": "1.9.21",
  "@stencil/core": "4.45.8",
  "web-component-base": "6.2.1",
  esbuild: "0.25.12",
};

const JODS_VERSIONS = ["6.0.0", "6.1.0", "6.2.0", "6.2.1"];

const JODS_COMMITS = {
  "6.0.0": "e434023b",
  "6.1.0": "68e2f965",
  "6.2.0": "39b5097f",
  "6.2.1": "8c4d83ea",
};

const FIXTURES = {
  counter: "One button and a count. Click increments.",
  app: "A small todo app: add, toggle, remove, filter, and a count shared by two elements.",
};

const LIBRARIES = [
  {
    id: "jods",
    name: "jods",
    dir: "jods",
    entry: "jods + jods/element + jods/html",
    includes_store: true,
    packageName: "jods",
  },
  {
    id: "lit",
    name: "lit",
    dir: "lit",
    entry: "lit (LitElement + html)",
    includes_store: false,
    packageName: "lit",
  },
  {
    id: "fast",
    name: "FAST Element",
    dir: "fast",
    entry: "@microsoft/fast-element",
    includes_store: false,
    packageName: "@microsoft/fast-element",
  },
  {
    id: "hybrids",
    name: "hybrids",
    dir: "hybrids",
    entry: "hybrids (html + define + store in app)",
    includes_store: true,
    packageName: "hybrids",
  },
  {
    id: "atomico",
    name: "atomico",
    dir: "atomico",
    entry: "atomico (c + h + hooks)",
    includes_store: false,
    packageName: "atomico",
  },
  {
    id: "stencil",
    name: "Stencil",
    dir: "stencil",
    entry:
      "@stencil/core (compiled dist-custom-elements, externalRuntime: false)",
    includes_store: false,
    packageName: "@stencil/core",
    stencil: true,
  },
  {
    id: "lume",
    name: "Lume Element",
    dir: "lume",
    entry: "@lume/element + solid-js/html",
    includes_store: false,
    packageName: "@lume/element",
  },
  {
    id: "web-component-base",
    name: "Web Component Base",
    dir: "web-component-base",
    entry: "web-component-base (WebComponent + html)",
    includes_store: false,
    packageName: "web-component-base",
  },
];

const SOURCE_EXT = new Set([".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"]);

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0) {
    throw new Error(
      `${cmd} ${args.join(" ")} failed:\n${result.stderr || result.stdout}`,
    );
  }
  return result.stdout;
}

/**
 * LOC: non-blank, non-comment lines.
 * Strips // line comments and block comments, then counts lines with
 * remaining non-whitespace content. Strings and templates are preserved.
 */
function countLoc(source) {
  let cleaned = "";
  let i = 0;
  let inLine = false;
  let inBlock = false;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];
    if (inLine) {
      if (c === "\n") {
        inLine = false;
        cleaned += c;
      }
      i++;
      continue;
    }
    if (inBlock) {
      if (c === "*" && next === "/") {
        inBlock = false;
        i += 2;
        continue;
      }
      if (c === "\n") cleaned += c;
      i++;
      continue;
    }
    if (inSingle) {
      cleaned += c;
      if (c === "\\" && next) {
        cleaned += next;
        i += 2;
        continue;
      }
      if (c === "'") inSingle = false;
      i++;
      continue;
    }
    if (inDouble) {
      cleaned += c;
      if (c === "\\" && next) {
        cleaned += next;
        i += 2;
        continue;
      }
      if (c === '"') inDouble = false;
      i++;
      continue;
    }
    if (inTemplate) {
      cleaned += c;
      if (c === "\\" && next) {
        cleaned += next;
        i += 2;
        continue;
      }
      if (c === "`") inTemplate = false;
      i++;
      continue;
    }
    if (c === "/" && next === "/") {
      inLine = true;
      i += 2;
      continue;
    }
    if (c === "/" && next === "*") {
      inBlock = true;
      i += 2;
      continue;
    }
    if (c === "'") {
      inSingle = true;
      cleaned += c;
      i++;
      continue;
    }
    if (c === '"') {
      inDouble = true;
      cleaned += c;
      i++;
      continue;
    }
    if (c === "`") {
      inTemplate = true;
      cleaned += c;
      i++;
      continue;
    }
    cleaned += c;
    i++;
  }
  return cleaned.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
}

function walkSources(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walkSources(full, out);
    else if (SOURCE_EXT.has(extname(name))) out.push(full);
  }
  return out;
}

/** Source files for a fixture: file named counter/app, or a counter/app directory. */
function fixtureSources(libDir, fixture) {
  const dir = join(fixturesRoot, libDir);
  const nested = join(dir, fixture);
  if (existsSync(nested) && statSync(nested).isDirectory()) {
    return walkSources(nested);
  }
  const files = readdirSync(dir)
    .filter((name) => basename(name, extname(name)) === fixture)
    .map((name) => join(dir, name));
  if (files.length === 0) {
    throw new Error(`No ${fixture} fixture in ${dir}`);
  }
  return files;
}

/** Bundle entry for a non-Stencil fixture. */
function fixtureEntry(libDir, fixture) {
  const sources = fixtureSources(libDir, fixture);
  // Prefer counter.js / app.js over siblings.
  const preferred = sources.find((f) => {
    const base = basename(f);
    return base === `${fixture}.js` || base === `${fixture}.ts`;
  });
  return preferred || sources[0];
}

function locFor(libDir, fixture) {
  return fixtureSources(libDir, fixture).reduce(
    (sum, file) => sum + countLoc(readFileSync(file, "utf8")),
    0,
  );
}

function gzipBytes(code) {
  const buf = Buffer.isBuffer(code) ? code : Buffer.from(code);
  return gzipSync(buf, { level: 9 }).length;
}

async function measureEntry(
  esbuild,
  entry,
  nodePaths,
  alias = {},
  { stage = true } = {},
) {
  // Stage outside the repo so esbuild does not walk up into this workspace's
  // own package.json (named "jods") and resolve the local checkout instead of
  // a pinned install. Stencil compiled entries skip staging so relative
  // imports to ../dist/components keep working.
  if (!stage) {
    const result = await esbuild.build({
      absWorkingDir: dirname(entry),
      entryPoints: [entry],
      bundle: true,
      minify: true,
      write: false,
      format: "esm",
      platform: "browser",
      target: "es2020",
      logLevel: "silent",
      nodePaths,
      alias,
      conditions: ["import", "module", "browser", "default"],
    });
    return gzipBytes(result.outputFiles[0].contents);
  }

  const stageDir = mkdtempSync(join(tmpdir(), "jods-wc-entry-"));
  try {
    const entryDir = dirname(entry);
    cpSync(entryDir, join(stageDir, "src"), { recursive: true });
    const stagedEntry = join(stageDir, "src", basename(entry));
    const result = await esbuild.build({
      absWorkingDir: stageDir,
      entryPoints: [stagedEntry],
      bundle: true,
      minify: true,
      write: false,
      format: "esm",
      platform: "browser",
      target: "es2020",
      logLevel: "silent",
      nodePaths,
      alias,
      conditions: ["import", "module", "browser", "default"],
    });
    return gzipBytes(result.outputFiles[0].contents);
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}

function buildStencilFixture(work, stencilVersion, fixture) {
  const dir = join(work, `stencil-${fixture}`);
  const srcRoot = join(fixturesRoot, "stencil", fixture);
  mkdirSync(join(dir, "src/components"), { recursive: true });
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify(
      {
        name: `stencil-${fixture}`,
        private: true,
        packageManager: PACKAGE_MANAGER,
        scripts: { build: "stencil build" },
        dependencies: { "@stencil/core": stencilVersion },
      },
      null,
      2,
    ),
  );
  writeFileSync(
    join(dir, "stencil.config.ts"),
    `import { Config } from '@stencil/core';
export const config: Config = {
  namespace: 'jods-wc',
  outputTargets: [{
    type: 'dist-custom-elements',
    customElementsExportBehavior: 'single-export-module',
    externalRuntime: false,
    minify: true,
  }],
};
`,
  );
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          allowSyntheticDefaultImports: true,
          declaration: false,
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
      },
      null,
      2,
    ),
  );

  // Copy fixture sources into src/components (and shared modules beside them).
  for (const file of walkSources(srcRoot)) {
    const rel = relative(srcRoot, file);
    const dest = join(dir, "src/components", rel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(file, dest);
  }

  const componentFiles = walkSources(join(dir, "src/components")).filter((f) =>
    /\.(tsx|jsx)$/.test(f),
  );
  const exports = componentFiles
    .map((f) => {
      const rel = "./" + relative(join(dir, "src"), f).replace(/\\/g, "/").replace(/\.(tsx|jsx|ts|js)$/, "");
      return `export * from '${rel}';`;
    })
    .join("\n");
  writeFileSync(join(dir, "src/index.ts"), exports + "\n");

  run("pnpm", ["install"], dir);
  run("pnpm", ["build"], dir);

  const measureDir = join(dir, "measure-entry");
  mkdirSync(measureDir, { recursive: true });
  const distComponents = join(dir, "dist/components");
  const compiled = existsSync(distComponents)
    ? readdirSync(distComponents).filter((n) => n.endsWith(".js"))
    : [];
  if (compiled.length === 0) {
    throw new Error(`Stencil build produced no dist/components/*.js for ${fixture}`);
  }
  writeFileSync(
    join(measureDir, "entry.js"),
    compiled.map((n) => `import "../dist/components/${n}";`).join("\n") +
      "\nconsole.log('ok');\n",
  );
  return { entry: join(measureDir, "entry.js"), nodePaths: [join(dir, "node_modules")] };
}

function toolsMeta(esbuildVersion) {
  return {
    node: `${process.versions.node.split(".")[0]}.x`,
    pnpm: "10.11.0",
    bundler: `esbuild ${esbuildVersion}`,
    minifier: "esbuild",
    gzip: "zlib level 9",
    browser: "not used (size and loc only)",
  };
}

function runtimePlaceholder() {
  return {
    create_1k_ms: null,
    update_1k_ms: null,
    runs: null,
    stat: "median",
    env: {
      browser: null,
      os: null,
      cpu: null,
      cpu_throttle: null,
      headless: null,
    },
  };
}

function libraryRow({
  name,
  version,
  entry,
  includes_store,
  size_gzip_b,
  loc,
  notes = "",
  failReasons = {},
}) {
  const not_measured = [
    {
      field: "runtime",
      reason: "owned by runtime scorecard; not measured by size harness",
    },
  ];
  for (const fixture of ["counter", "app"]) {
    if (size_gzip_b[fixture] == null) {
      not_measured.push({
        field: `size_gzip_b.${fixture}`,
        reason: failReasons[`size_gzip_b.${fixture}`] || "not measured",
      });
    }
    if (loc[fixture] == null) {
      not_measured.push({
        field: `loc.${fixture}`,
        reason: failReasons[`loc.${fixture}`] || "not measured",
      });
    }
  }
  return {
    name,
    version,
    entry,
    includes_store,
    size_gzip_b,
    loc,
    runtime: runtimePlaceholder(),
    not_measured,
    notes,
  };
}

async function measureLibrary(
  esbuild,
  lib,
  nodePaths,
  work,
  stencilVersion,
  alias = {},
) {
  const loc = {
    counter: locFor(lib.dir, "counter"),
    app: locFor(lib.dir, "app"),
  };
  const size_gzip_b = { counter: null, app: null };
  const failReasons = {};
  const notes = [];

  for (const fixture of ["counter", "app"]) {
    try {
      if (lib.stencil) {
        const built = buildStencilFixture(work, stencilVersion, fixture);
        size_gzip_b[fixture] = await measureEntry(
          esbuild,
          built.entry,
          built.nodePaths,
          {},
          { stage: false },
        );
        notes.push(
          `${fixture}: Stencil dist-custom-elements with externalRuntime: false, then esbuild minify + gzip level 9`,
        );
      } else {
        const entry = fixtureEntry(lib.dir, fixture);
        // For directory fixtures (stencil already handled), entry is a file;
        // copy its parent so relative imports resolve. For flat counter.js,
        // parent is the lib dir which may include the other fixture - fine.
        size_gzip_b[fixture] = await measureEntry(
          esbuild,
          entry,
          nodePaths,
          alias,
        );
      }
    } catch (err) {
      console.error(`Failed ${lib.name} ${fixture}:`, err.message);
      size_gzip_b[fixture] = null;
      failReasons[`size_gzip_b.${fixture}`] = String(err.message)
        .split("\n")[0]
        .slice(0, 200);
    }
  }

  return { size_gzip_b, loc, notes: notes.join("; "), failReasons };
}

async function main() {
  const work = mkdtempSync(join(tmpdir(), "jods-wc-measure-"));
  const competitorWork = join(work, "competitors");
  mkdirSync(competitorWork);

  writeFileSync(
    join(competitorWork, "package.json"),
    JSON.stringify(
      {
        name: "jods-wc-competitors",
        private: true,
        type: "module",
        packageManager: PACKAGE_MANAGER,
      },
      null,
      2,
    ),
  );

  const competitorSpecs = Object.entries(PINS).map(
    ([name, ver]) => `${name}@${ver}`,
  );
  console.error(`Installing competitors into ${competitorWork}...`);
  run("pnpm", ["add", ...competitorSpecs], competitorWork);

  const requireCompetitor = createRequire(join(competitorWork, "package.json"));
  const esbuild = await import(
    pathToFileURL(join(competitorWork, "node_modules/esbuild/lib/main.js")).href
  );
  const esbuildVersion = requireCompetitor(
    join(competitorWork, "node_modules/esbuild/package.json"),
  ).version;
  const competitorNodePaths = [join(competitorWork, "node_modules")];
  const versionOf = (name) =>
    requireCompetitor(
      join(competitorWork, "node_modules", name, "package.json"),
    ).version;

  const competitorRows = [];
  for (const lib of LIBRARIES) {
    if (lib.id === "jods") continue;
    console.error(`Measuring ${lib.name}...`);
    const measured = await measureLibrary(
      esbuild,
      lib,
      competitorNodePaths,
      work,
      versionOf("@stencil/core"),
    );
    competitorRows.push(
      libraryRow({
        name: lib.name,
        version: versionOf(lib.packageName),
        entry: lib.entry,
        includes_store: lib.includes_store,
        size_gzip_b: measured.size_gzip_b,
        loc: measured.loc,
        notes: measured.notes,
        failReasons: measured.failReasons,
      }),
    );
  }

  const releases = [];
  const measuredAt = new Date().toISOString();

  for (const jodsVersion of JODS_VERSIONS) {
    const jodsWork = join(work, `jods-${jodsVersion}`);
    mkdirSync(jodsWork);
    writeFileSync(
      join(jodsWork, "package.json"),
      JSON.stringify(
        {
          name: `jods-wc-${jodsVersion}`,
          private: true,
          type: "module",
          packageManager: PACKAGE_MANAGER,
        },
        null,
        2,
      ),
    );

    let jodsRow;
    try {
      console.error(`Installing and measuring jods@${jodsVersion}...`);
      run("pnpm", ["add", `jods@${jodsVersion}`], jodsWork);
      const jodsPkg = JSON.parse(
        readFileSync(join(jodsWork, "node_modules/jods/package.json"), "utf8"),
      );
      const jodsRoot = join(jodsWork, "node_modules/jods");
      const measured = await measureLibrary(
        esbuild,
        LIBRARIES[0],
        [join(jodsWork, "node_modules")],
        work,
        versionOf("@stencil/core"),
        {
          // Force subpaths to the installed package; workspace name is also jods.
          jods: jodsRoot,
          "jods/element": join(jodsRoot, "dist/element.js"),
          "jods/html": join(jodsRoot, "dist/html.js"),
        },
      );
      jodsRow = libraryRow({
        name: "jods",
        version: jodsPkg.version,
        entry: "jods + jods/element + jods/html",
        includes_store: true,
        size_gzip_b: measured.size_gzip_b,
        loc: measured.loc,
        notes: measured.notes,
        failReasons: measured.failReasons,
      });
    } catch (err) {
      console.error(`Skipping jods@${jodsVersion}:`, err.message);
      const reason = String(err.message).split("\n")[0].slice(0, 200);
      jodsRow = libraryRow({
        name: "jods",
        version: jodsVersion,
        entry: "jods + jods/element + jods/html",
        includes_store: true,
        size_gzip_b: { counter: null, app: null },
        loc: {
          counter: locFor("jods", "counter"),
          app: locFor("jods", "app"),
        },
        notes: `Could not install or measure jods@${jodsVersion}`,
        failReasons: {
          "size_gzip_b.counter": reason,
          "size_gzip_b.app": reason,
        },
      });
    }

    releases.push({
      jods_version: jodsVersion,
      jods_commit: JODS_COMMITS[jodsVersion],
      measured_at: measuredAt,
      tools: toolsMeta(esbuildVersion),
      libraries: [jodsRow, ...competitorRows],
    });
  }

  const history = {
    schema_version: 1,
    fixtures: FIXTURES,
    releases,
  };

  const json = JSON.stringify(history, null, 2) + "\n";
  if (writeOut) {
    writeFileSync(historyPath, json);
    console.error(`Wrote ${historyPath}`);
  }
  process.stdout.write(json);
  rmSync(work, { recursive: true, force: true });
}

try {
  await main();
} finally {
  process.chdir(startDir);
}
