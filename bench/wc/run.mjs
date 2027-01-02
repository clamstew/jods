#!/usr/bin/env node
/**
 * Shared real-browser Web Components runtime benchmark.
 *
 * Compares jods against Lit, FAST Element, Hybrids, Atomico, Stencil,
 * Lume Element, and Web Component Base on identical keyed 1,000-row table
 * operations in real headless Chrome.
 *
 * Usage:
 *   node bench/wc/run.mjs [--rounds 11] [--warmup 3] [--only jods-h,lit] [--no-write] [--reinstall]
 */
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus, platform, arch, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { mergeRuntimeHistory } from "./history.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const depsDir = join(tmpdir(), "jods-wc-bench-deps");

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
};
const hasFlag = (name) => args.includes(name);

const ROUNDS = Number(flag("--rounds", "11"));
const WARMUP = Number(flag("--warmup", "3"));
const ONLY = flag("--only", "") ? flag("--only", "").split(",").map((s) => s.trim()).filter(Boolean) : null;
const NO_WRITE = hasFlag("--no-write");
const REINSTALL = hasFlag("--reinstall");

const LIBRARIES = [
  {
    id: "jods-h",
    name: "jods",
    pkg: "jods",
    entry: "jods + jods/element + jods/h + jods/list",
    includes_store: true,
    fixture: "fixtures/jods-h/index.js",
    notes: "Keyed table using store(), JodsElement, jods/h, and jods/list reconcileList().",
  },
  {
    id: "jods-html",
    name: "jods",
    pkg: "jods",
    entry: "jods + jods/element + jods/html",
    includes_store: true,
    fixture: "fixtures/jods-html/index.js",
    notes: "Keyed table using store(), JodsElement, and jods/html tagged templates.",
  },
  {
    id: "jods-html-control",
    name: "jods (control)",
    pkg: "jods",
    entry: "jods + jods/element + jods/html",
    includes_store: true,
    control: true,
    controlOf: "jods-html",
    fixture: "fixtures/jods-html/index.js",
    notes: "Identical duplicate of jods-html interleaved as an A/A noise-floor control.",
  },
  {
    id: "lit",
    name: "Lit",
    pkg: "lit",
    entry: "lit + lit/directives/repeat.js",
    includes_store: false,
    fixture: "fixtures/lit/index.js",
    notes: "Light DOM LitElement with lit repeat() directive.",
  },
  {
    id: "fast",
    name: "FAST Element",
    pkg: "@microsoft/fast-element",
    entry: "@microsoft/fast-element",
    includes_store: false,
    fixture: "fixtures/fast/index.js",
    notes: "Light DOM FASTElement (shadowOptions: null) with repeat().",
  },
  {
    id: "hybrids",
    name: "Hybrids",
    pkg: "hybrids",
    entry: "hybrids",
    includes_store: false,
    fixture: "fixtures/hybrids/index.js",
    notes: "Light DOM Hybrids define() with html().key(id).",
  },
  {
    id: "atomico",
    name: "Atomico",
    pkg: "atomico",
    entry: "atomico",
    includes_store: false,
    fixture: "fixtures/atomico/index.js",
    notes: "Light DOM Atomico c() + h() with keyed tr elements.",
  },
  {
    id: "stencil",
    name: "Stencil",
    pkg: "@stencil/core",
    entry: "@stencil/core (dist-custom-elements)",
    includes_store: false,
    fixture: "fixtures/stencil",
    stencil: true,
    notes: "Light DOM Stencil dist-custom-elements build (externalRuntime: false).",
  },
  {
    id: "lume",
    name: "Lume Element",
    pkg: "@lume/element",
    entry: "@lume/element + solid-js/html",
    includes_store: false,
    fixture: "fixtures/lume/index.js",
    notes: "Light DOM Lume Element (hasShadow = false) with solid-js/html and <Index>.",
  },
  {
    id: "wcb",
    name: "Web Component Base",
    pkg: "web-component-base",
    entry: "web-component-base",
    includes_store: false,
    fixture: "fixtures/wcb/index.js",
    notes: "Light DOM WebComponent with built-in html template tag.",
  },
];

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function ensureDeps() {
  // Reuse #686's bench/wc/package.json and pnpm-lock.yaml as the single source
  // of truth for pinned competitor versions, esbuild, and playwright-core.
  const srcPkgPath = join(here, "package.json");
  const srcLockPath = join(here, "pnpm-lock.yaml");
  const srcPkgText = readFileSync(srcPkgPath, "utf8");
  const srcLockText = existsSync(srcLockPath) ? readFileSync(srcLockPath, "utf8") : "";
  const dstPkgPath = join(depsDir, "package.json");
  const dstLockPath = join(depsDir, "pnpm-lock.yaml");
  const needsInstall =
    REINSTALL ||
    !existsSync(join(depsDir, "node_modules")) ||
    !existsSync(dstPkgPath) ||
    readFileSync(dstPkgPath, "utf8") !== srcPkgText ||
    (srcLockText && (!existsSync(dstLockPath) || readFileSync(dstLockPath, "utf8") !== srcLockText));

  if (needsInstall) {
    rmSync(depsDir, { recursive: true, force: true });
    mkdirSync(depsDir, { recursive: true });
    writeFileSync(dstPkgPath, srcPkgText);
    if (srcLockText) writeFileSync(dstLockPath, srcLockText);
    const installArgs = srcLockText ? ["install", "--frozen-lockfile"] : ["install"];
    const res = spawnSync("pnpm", installArgs, {
      cwd: depsDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, COREPACK_HOME: process.env.COREPACK_HOME || join(tmpdir(), "corepack") },
    });
    if (res.status !== 0) {
      throw new Error("pnpm install failed in " + depsDir + ":\n" + (res.stderr || res.stdout));
    }
  }

  // Always copy the current repo's built jods dist/ into depsDir/node_modules/jods.
  if (!existsSync(join(root, "dist/index.js"))) {
    throw new Error("dist/index.js not found: run pnpm build first");
  }
  const jodsDest = join(depsDir, "node_modules/jods");
  rmSync(jodsDest, { recursive: true, force: true });
  mkdirSync(jodsDest, { recursive: true });
  cpSync(join(root, "package.json"), join(jodsDest, "package.json"));
  cpSync(join(root, "dist"), join(jodsDest, "dist"), { recursive: true });
}

function buildStencilFixture() {
  const buildDir = join(depsDir, "stencil-build");
  rmSync(buildDir, { recursive: true, force: true });
  mkdirSync(join(buildDir, "src/components/x-bench"), { recursive: true });

  cpSync(
    join(here, "fixtures/stencil/src/components/x-bench/x-bench.tsx"),
    join(buildDir, "src/components/x-bench/x-bench.tsx")
  );
  cpSync(join(here, "fixtures/stencil/entry.js"), join(buildDir, "entry.js"));

  writeFileSync(
    join(buildDir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "es2022",
        module: "esnext",
        moduleResolution: "node",
        experimentalDecorators: true,
        jsx: "react",
        jsxFactory: "h",
        lib: ["dom", "es2022"],
      },
      include: ["src"],
    })
  );

  writeFileSync(
    join(buildDir, "stencil.config.ts"),
    `import { Config } from "@stencil/core";
export const config: Config = {
  namespace: "bench",
  outputTargets: [
    {
      type: "dist-custom-elements",
      customElementsExportBehavior: "single-export-module",
      externalRuntime: false,
      minify: true,
    },
  ],
};
`
  );

  const stencilBin = join(depsDir, "node_modules/.bin/stencil");
  const res = spawnSync(stencilBin, ["build"], {
    cwd: buildDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (res.status !== 0) {
    throw new Error("stencil build failed: " + (res.stderr || res.stdout).slice(0, 500));
  }
  return join(buildDir, "entry.js");
}

async function bundleAll(esbuild, selected) {
  const bundles = {};
  const errors = {};
  for (const lib of selected) {
    try {
      const entryPoint = lib.stencil ? buildStencilFixture() : join(here, lib.fixture);
      const out = await esbuild.build({
        entryPoints: [entryPoint],
        bundle: true,
        minify: true,
        format: "esm",
        target: "es2022",
        write: false,
        define: { "process.env.NODE_ENV": '"production"' },
        conditions: ["production"],
        nodePaths: [join(depsDir, "node_modules")],
      });
      const file = out.outputFiles[0];
      bundles[lib.id] = {
        code: file.text,
        gzipBytes: gzipSync(file.contents, { level: 9 }).length,
      };
    } catch (err) {
      errors[lib.id] = String(err.message || err);
    }
  }
  return { bundles, errors };
}

/**
 * Runs inside each fresh browser page.
 * Measures create1k, update1k, swap, and clear with forced layout.
 * Handles both microtask-scheduled and rAF-scheduled libraries.
 */
async function inPage({ warmup }) {
  const bench = window.bench;
  const words = ["acorn", "nut", "leaf", "pond", "duck", "hoodie", "branch"];
  const make = (n) =>
    Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      label: words[(i + 1) % 7] + " " + (i + 1),
    }));

  const getTbody = () => {
    const host = document.querySelector("x-bench");
    const root = host && host.shadowRoot ? host.shadowRoot : host || document;
    return root.querySelector("tbody") || root.querySelector("table");
  };

  const readLabels = () => {
    const tb = getTbody();
    if (!tb) return [];
    const out = [];
    for (let i = 0; i < tb.children.length; i++) {
      out.push(tb.children[i].children[1].textContent);
    }
    return out;
  };

  const origRaf = window.__origRaf || window.requestAnimationFrame.bind(window);

  const microtaskTick = () =>
    new Promise((done) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = done;
      port2.postMessage(0);
    });

  const nextFrame = () =>
    new Promise((done) => origRaf(() => setTimeout(done, 0)));

  // Detect whether this library commits on microtask or needs rAF.
  let usesRaf = false;
  bench.set(make(5));
  await microtaskTick();
  if (readLabels().length !== 5) {
    await nextFrame();
    if (readLabels().length === 5) {
      usesRaf = true;
    } else {
      throw new Error("fixture failed to render 5 probe rows");
    }
  }
  bench.set([]);
  await (usesRaf ? nextFrame() : microtaskTick());

  const waitCommit = async (checkDone) => {
    if (typeof bench.waitCommit === "function") {
      await bench.waitCommit();
      if (checkDone()) return;
    }
    await Promise.resolve();
    if (checkDone()) return;
    await microtaskTick();
    if (checkDone()) return;
    // Library schedules asynchronously (e.g. rAF); wait until committed.
    for (let tries = 0; tries < 5; tries++) {
      await new Promise((done) => origRaf(done));
      await Promise.resolve();
      if (checkDone()) return;
      await microtaskTick();
      if (checkDone()) return;
    }
    throw new Error("DOM did not reach expected state after 5 frames");
  };

  const timeOp = async (fn, checkDone) => {
    // Start cleanly after paint so GC/previous layout does not bleed in.
    await nextFrame();
    // Record when the library's first requestAnimationFrame callback starts
    // (hooked before module load so libraries that cache rAF at import time,
    // such as FAST Element, are covered too) and subtract the idle vsync wait.
    let firstRafStart = null;
    if (typeof window.__setRafHook === "function") {
      window.__setRafHook((t) => {
        firstRafStart = t;
      });
    }
    try {
      const start = performance.now();
      fn();
      await Promise.resolve();
      const afterFn = performance.now();
      await waitCommit(checkDone);
      void document.body.offsetHeight;
      const end = performance.now();
      const idleRafWait = firstRafStart !== null ? Math.max(0, firstRafStart - afterFn) : 0;
      return Math.max(0, end - start - idleRafWait);
    } finally {
      if (typeof window.__setRafHook === "function") window.__setRafHook(null);
    }
  };

  const resetEmpty = async () => {
    bench.set([]);
    await waitCommit(() => readLabels().length === 0);
  };

  const reset1k = async () => {
    bench.set([]);
    await waitCommit(() => readLabels().length === 0);
    bench.set(make(1000));
    await waitCommit(() => readLabels().length === 1000);
  };

  // Warmup iterations (discarded).
  for (let w = 0; w < warmup; w++) {
    await resetEmpty();
    bench.set(make(1000));
    await waitCommit(() => readLabels().length === 1000);
    void document.body.offsetHeight;

    const firstBefore = readLabels()[0];
    bench.updateAll();
    await waitCommit(() => readLabels()[0] === firstBefore + "!");
    void document.body.offsetHeight;

    const b1 = readLabels()[1];
    const b998 = readLabels()[998];
    bench.swap();
    await waitCommit(() => readLabels()[1] === b998 && readLabels()[998] === b1);
    void document.body.offsetHeight;

    const b500 = readLabels()[500];
    bench.tickOne();
    await waitCommit(() => readLabels()[500] === b500 + "!");
    void document.body.offsetHeight;

    bench.removeOne();
    await waitCommit(() => readLabels().length === 999);
    void document.body.offsetHeight;

    bench.set([]);
    await waitCommit(() => readLabels().length === 0);
    void document.body.offsetHeight;
  }

  // Measured operations (1 full sample per page).
  await resetEmpty();
  const create1k = await timeOp(
    () => bench.set(make(1000)),
    () => {
      const tb = getTbody();
      return tb && tb.children.length === 1000 && tb.children[999].children[1].textContent.endsWith(" 1000");
    }
  );
  const afterCreate = readLabels();
  if (afterCreate.length !== 1000 || afterCreate[0] !== "nut 1" || !afterCreate[999].endsWith(" 1000")) {
    throw new Error("create1k verification failed");
  }

  const prevFirst = afterCreate[0];
  const prevMid = afterCreate[500];
  const prevLast = afterCreate[999];
  const update1k = await timeOp(
    () => bench.updateAll(),
    () => {
      const tb = getTbody();
      return (
        tb &&
        tb.children.length === 1000 &&
        tb.children[0].children[1].textContent === prevFirst + "!" &&
        tb.children[999].children[1].textContent === prevLast + "!"
      );
    }
  );
  const afterUpdate = readLabels();
  if (afterUpdate[500] !== prevMid + "!") {
    throw new Error("update1k verification failed");
  }

  const row1 = afterUpdate[1];
  const row2 = afterUpdate[2];
  const row998 = afterUpdate[998];
  const swap = await timeOp(
    () => bench.swap(),
    () => {
      const tb = getTbody();
      return (
        tb &&
        tb.children.length === 1000 &&
        tb.children[1].children[1].textContent === row998 &&
        tb.children[998].children[1].textContent === row1
      );
    }
  );
  const afterSwap = readLabels();
  if (afterSwap[2] !== row2) {
    throw new Error("swap verification failed");
  }

  const row499 = afterSwap[499];
  const row500 = afterSwap[500];
  const row501 = afterSwap[501];
  const tickOne = await timeOp(
    () => bench.tickOne(),
    () => {
      const tb = getTbody();
      return tb && tb.children.length === 1000 && tb.children[500].children[1].textContent === row500 + "!";
    }
  );
  const afterTick = readLabels();
  if (afterTick[499] !== row499 || afterTick[501] !== row501) {
    throw new Error("tickOne verification failed");
  }

  const clear = await timeOp(
    () => bench.set([]),
    () => {
      const tb = getTbody();
      return tb && tb.children.length === 0;
    }
  );

  await reset1k();
  const beforeRemove = readLabels();
  const rem499 = beforeRemove[499];
  const rem501 = beforeRemove[501];
  const removeOne = await timeOp(
    () => bench.removeOne(),
    () => {
      const tb = getTbody();
      return tb && tb.children.length === 999 && tb.children[500].children[1].textContent === rem501;
    }
  );
  const afterRemove = readLabels();
  if (afterRemove.length !== 999 || afterRemove[499] !== rem499 || afterRemove[500] !== rem501) {
    throw new Error("removeOne verification failed");
  }

  return { create1k, update1k, swap, clear, tickOne, removeOne, usesRaf };
}

function getEnvInfo(browserVersion, pwVersion, esbuildVersion) {
  const cpuList = cpus();
  const cpuModel = cpuList[0]?.model?.trim() || "unknown";
  const jodsPkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const jodsCommit = execFileSync("git", ["rev-parse", "--short=9", "HEAD"], {
    cwd: root,
    encoding: "utf8",
  }).trim();
  let pnpmVersion = "unknown";
  try {
    pnpmVersion = execFileSync("pnpm", ["-v"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, COREPACK_HOME: process.env.COREPACK_HOME || join(tmpdir(), "corepack") },
    }).trim();
  } catch {
    // ignore
  }
  return {
    jodsVersion: jodsPkg.version,
    jodsCommit,
    nodeVersion: process.versions.node,
    pnpmVersion,
    esbuildVersion,
    playwrightVersion: pwVersion,
    browser: "chrome " + browserVersion,
    os: platform() + " " + arch(),
    cpu: cpuModel + " (" + cpuList.length + " vCPU)",
    cpu_throttle: 1,
    headless: true,
  };
}

function updateHistoryFile(envInfo, libraryRows) {
  const historyPath = join(root, "bench/wc-history.json");
  let history;
  if (existsSync(historyPath)) {
    history = JSON.parse(readFileSync(historyPath, "utf8"));
  } else {
    history = {
      schema_version: 1,
      fixtures: {
        counter: "One button and a count. Click increments.",
        app: "A small todo app: add, toggle, remove, filter, and a count shared by two elements.",
      },
      releases: [],
    };
  }

  const releaseEntry = {
    jods_version: envInfo.jodsVersion,
    jods_commit: envInfo.jodsCommit,
    measured_at: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
    tools: {
      node: envInfo.nodeVersion,
      pnpm: envInfo.pnpmVersion,
      bundler: "esbuild " + envInfo.esbuildVersion,
      minifier: "esbuild",
      gzip: "zlib level 9",
      browser: envInfo.browser + " (playwright-core " + envInfo.playwrightVersion + ")",
    },
    libraries: libraryRows,
  };

  // Keep one record per release and preserve the size/LOC pass.
  mergeRuntimeHistory(history, releaseEntry);

  writeFileSync(historyPath, JSON.stringify(history, null, 2) + "\n");
}

async function main() {
  ensureDeps();
  const require = createRequire(join(depsDir, "package.json"));
  const esbuild = require("esbuild");
  const { chromium } = require("playwright-core");
  const pwVersion = require("playwright-core/package.json").version;

  const selected = ONLY ? LIBRARIES.filter((l) => ONLY.includes(l.id)) : LIBRARIES;
  if (selected.length === 0) {
    throw new Error("No matching libraries for --only");
  }

  const versions = {};
  for (const lib of selected) {
    versions[lib.id] = require(join(depsDir, "node_modules", lib.pkg, "package.json")).version;
  }

  console.log(`Bundling ${selected.length} Web Components fixtures...`);
  const { bundles, errors } = await bundleAll(esbuild, selected);

  const runnable = selected.filter((l) => bundles[l.id]);
  const launchOpts = process.env.CHROME
    ? { executablePath: process.env.CHROME, headless: true }
    : { channel: "chrome", headless: true };

  const browser = await chromium.launch(launchOpts);
  const browserVersion = browser.version();
  const envInfo = getEnvInfo(browserVersion, pwVersion, esbuild.version);

  const samples = Object.fromEntries(
    selected.map((l) => [l.id, { create1k: [], update1k: [], swap: [], clear: [], tickOne: [], removeOne: [], usesRaf: false }])
  );
  const runtimeErrors = { ...errors };

  console.log(`Running ${ROUNDS} interleaved rounds (${WARMUP} warmup per page) in ${envInfo.browser}...`);

  try {
    for (let round = 0; round < ROUNDS; round++) {
      const order = runnable.map((_, i) => runnable[(i + round * 3) % runnable.length]);
      for (const lib of order) {
        if (runtimeErrors[lib.id]) continue;
        const page = await browser.newPage();
        const pageErrors = [];
        page.on("pageerror", (e) => pageErrors.push(e.message));
        try {
          await page.setContent(
            "<!doctype html><style>table{border-collapse:collapse}td{padding:2px 6px}</style>" +
              "<script>(()=>{const o=window.requestAnimationFrame.bind(window);let h=null;" +
              "window.__origRaf=o;window.__setRafHook=(fn)=>{h=fn;};" +
              "window.requestAnimationFrame=(cb)=>o((ts)=>{if(h){const f=h;h=null;f(performance.now());}return cb(ts);});" +
              "})();</script><body></body>"
          );
          await page.addScriptTag({ type: "module", content: bundles[lib.id].code });
          await page.waitForFunction(() => Boolean(window.bench), { timeout: 10000 });
          const res = await page.evaluate(inPage, { warmup: WARMUP });
          if (pageErrors.length > 0) throw new Error(pageErrors.join("; "));
          samples[lib.id].create1k.push(round2(res.create1k));
          samples[lib.id].update1k.push(round2(res.update1k));
          samples[lib.id].swap.push(round2(res.swap));
          samples[lib.id].clear.push(round2(res.clear));
          samples[lib.id].tickOne.push(round2(res.tickOne));
          samples[lib.id].removeOne.push(round2(res.removeOne));
          samples[lib.id].usesRaf = res.usesRaf;
        } catch (err) {
          runtimeErrors[lib.id] = String(err.message || err).split("\n")[0];
          console.error(`  [FAIL] ${lib.id}: ${runtimeErrors[lib.id]}`);
        } finally {
          await page.close();
        }
      }
      process.stdout.write(`  round ${round + 1}/${ROUNDS} done\n`);
    }
  } finally {
    await browser.close();
  }

  const summarize = (arr) =>
    arr.length
      ? {
          median: round2(median(arr)),
          min: round2(Math.min(...arr)),
          max: round2(Math.max(...arr)),
          samples: arr,
        }
      : null;

  const detailedResults = {
    measured_at: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
    rounds: ROUNDS,
    warmup: WARMUP,
    env: envInfo,
    libraries: {},
  };

  const historyRows = [];

  for (const lib of selected) {
    const err = runtimeErrors[lib.id];
    const s = samples[lib.id];
    const ok = !err && s.create1k.length > 0;
    const createStat = ok ? summarize(s.create1k) : null;
    const updateStat = ok ? summarize(s.update1k) : null;
    const swapStat = ok ? summarize(s.swap) : null;
    const clearStat = ok ? summarize(s.clear) : null;
    const tickOneStat = ok ? summarize(s.tickOne) : null;
    const removeOneStat = ok ? summarize(s.removeOne) : null;

    detailedResults.libraries[lib.id] = {
      name: lib.name,
      version: versions[lib.id],
      entry: lib.entry,
      status: ok ? "ok" : "not-run",
      reason: err || null,
      uses_raf: s.usesRaf,
      fixture_gzip_b: bundles[lib.id]?.gzipBytes ?? null,
      create_1k_ms: createStat,
      update_1k_ms: updateStat,
      swap_ms: swapStat,
      clear_ms: clearStat,
      tick_one_ms: tickOneStat,
      remove_one_ms: removeOneStat,
    };

    const notMeasured = [
      { field: "size_gzip_b.counter", reason: "owned by size/LOC pass (scripts/sizes/measure-wc.mjs)" },
      { field: "size_gzip_b.app", reason: "owned by size/LOC pass (scripts/sizes/measure-wc.mjs)" },
      { field: "loc.counter", reason: "owned by size/LOC pass (scripts/sizes/measure-wc.mjs)" },
      { field: "loc.app", reason: "owned by size/LOC pass (scripts/sizes/measure-wc.mjs)" },
    ];
    if (!ok) {
      notMeasured.push({ field: "runtime", reason: err || "failed to run" });
    }

    const extraNote = s.usesRaf
      ? " Schedules DOM commits on requestAnimationFrame (idle vsync wait excluded)."
      : "";

    if (lib.control) continue;

    historyRows.push({
      name: lib.name,
      version: versions[lib.id],
      entry: lib.entry,
      includes_store: lib.includes_store,
      size_gzip_b: { counter: null, app: null },
      loc: { counter: null, app: null },
      runtime: {
        create_1k_ms: ok ? createStat.median : null,
        update_1k_ms: ok ? updateStat.median : null,
        runs: ok ? s.create1k.length : null,
        stat: "median",
        env: {
          browser: envInfo.browser,
          os: envInfo.os,
          cpu: envInfo.cpu,
          cpu_throttle: envInfo.cpu_throttle,
          headless: envInfo.headless,
        },
      },
      not_measured: notMeasured,
      notes: lib.notes + extraNote,
    });
  }

  // Compute A/A noise floor from interleaved duplicate jods-html control.
  const controlOps = ["create_1k_ms", "update_1k_ms", "swap_ms", "clear_ms", "tick_one_ms", "remove_one_ms"];
  const primary = detailedResults.libraries["jods-html"];
  const control = detailedResults.libraries["jods-html-control"];
  if (primary?.status === "ok" && control?.status === "ok") {
    const spread = {};
    for (const op of controlOps) {
      const a = primary[op]?.median;
      const b = control[op]?.median;
      if (a != null && b != null) {
        const diff = round2(Math.abs(a - b));
        const mean = (a + b) / 2;
        spread[op] = {
          jods_html_ms: a,
          control_ms: b,
          abs_diff_ms: diff,
          pct_diff: mean > 0 ? round2((diff / mean) * 100) : 0,
        };
      }
    }
    detailedResults.control_spread = {
      primary_id: "jods-html",
      control_id: "jods-html-control",
      ops: spread,
    };
  }

  // Print clean summary table.
  console.log("\n=== Results (median ms, lower is faster) ===");
  const table = {};
  for (const lib of selected) {
    const r = detailedResults.libraries[lib.id];
    table[lib.id] =
      r.status === "ok"
        ? {
            version: r.version,
            "create1k (ms)": `${r.create_1k_ms.median} (${r.create_1k_ms.min}..${r.create_1k_ms.max})`,
            "update1k (ms)": `${r.update_1k_ms.median} (${r.update_1k_ms.min}..${r.update_1k_ms.max})`,
            "swap (ms)": `${r.swap_ms.median} (${r.swap_ms.min}..${r.swap_ms.max})`,
            "clear (ms)": `${r.clear_ms.median} (${r.clear_ms.min}..${r.clear_ms.max})`,
            "tickOne (ms)": `${r.tick_one_ms.median} (${r.tick_one_ms.min}..${r.tick_one_ms.max})`,
            "removeOne (ms)": `${r.remove_one_ms.median} (${r.remove_one_ms.min}..${r.remove_one_ms.max})`,
            raf: r.uses_raf ? "yes" : "no",
          }
        : { version: r.version, status: "not-run", reason: r.reason };
  }
  console.table(table);

  if (detailedResults.control_spread) {
    console.log("\n=== Noise floor (jods-html vs jods-html-control) ===");
    const spreadTable = {};
    for (const [op, s] of Object.entries(detailedResults.control_spread.ops)) {
      spreadTable[op] = {
        "jods-html (ms)": s.jods_html_ms,
        "control (ms)": s.control_ms,
        "spread (ms)": s.abs_diff_ms,
        "spread (%)": s.pct_diff + "%",
      };
    }
    console.table(spreadTable);
  }

  if (!NO_WRITE) {
    writeFileSync(join(here, "results.json"), JSON.stringify(detailedResults, null, 2) + "\n");
    if (!ONLY) {
      updateHistoryFile(envInfo, historyRows);
      console.log("Wrote bench/wc/results.json and updated bench/wc-history.json");
    } else {
      console.log("Wrote bench/wc/results.json (skipped bench/wc-history.json because --only was used)");
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
