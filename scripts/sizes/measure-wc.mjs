#!/usr/bin/env node
/**
 * Measures gzipped sizes of Web Component libraries the same way jods measures
 * its own: size-limit 11 + @size-limit/preset-small-lib (esbuild minify + gzip).
 *
 * Installs packages into a throwaway directory under the OS temp folder so the
 * repository lockfiles stay untouched. Prints JSON to stdout.
 *
 * Usage:
 *   node scripts/sizes/measure-wc.mjs
 *   node scripts/sizes/measure-wc.mjs --history [version...]
 *
 * With `--history`, it fills size and lines of code in bench/wc-history.json
 * from the fixtures in bench/wc/. See scripts/sizes/wc-history.mjs.
 *
 * Stencil is a compiler. This script also builds a minimal counter with
 * `externalRuntime: false` and measures that compiled file, which is the fair
 * runtime comparison.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const historyFlag = process.argv.indexOf("--history");
if (historyFlag !== -1) {
  const { measureHistory } = await import("./wc-history.mjs");
  await measureHistory(process.argv.slice(historyFlag + 1));
  process.exit(0);
}

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const work = mkdtempSync(join(tmpdir(), "jods-wc-sizes-"));
const startDir = process.cwd();

// pnpm 12 fails this install with ERR_PNPM_IGNORED_BUILDS.
const PACKAGE_MANAGER = "pnpm@10.11.0";

// The versions named in docs/docs/comparison.md.
const PACKAGES = [
  "lit@3.3.3",
  "@microsoft/fast-element@3.1.4",
  "hybrids@9.2.3",
  "atomico@2.2.0",
  "@lume/element@0.17.1",
  "solid-js@1.9.9",
  "@stencil/core@4.45.8",
  "web-component-base@6.2.1",
  "size-limit@11.2.0",
  "@size-limit/preset-small-lib@11.2.0",
];

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  if (result.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} failed:\n${result.stderr || result.stdout}`);
  }
  return result.stdout;
}

let smallLib, sizeLimit;

async function measure(importMap) {
  const [result] = await sizeLimit(smallLib, {
    checks: [
      {
        files: [],
        gzip: true,
        import: importMap,
        modifyEsbuildConfig: (config) => ({
          ...config,
          absWorkingDir: work,
          nodePaths: [join(work, "node_modules")],
          logLevel: "error",
          format: "esm",
        }),
      },
    ],
  });
  return result.size;
}

async function measureFiles(files) {
  const [result] = await sizeLimit(smallLib, {
    checks: [
      {
        files,
        gzip: true,
        modifyEsbuildConfig: (config) => ({
          ...config,
          absWorkingDir: work,
          nodePaths: [join(work, "node_modules")],
          logLevel: "error",
          format: "esm",
        }),
      },
    ],
  });
  return result.size;
}

async function main() {
  writeFileSync(
    join(work, "package.json"),
    JSON.stringify(
      { name: "jods-wc-sizes", private: true, type: "module", packageManager: PACKAGE_MANAGER },
      null,
      2
    )
  );
  run("pnpm", ["add", ...PACKAGES], work);

  // size-limit resolves its temporary entry from the current directory.
  process.chdir(work);

  const require = createRequire(join(work, "package.json"));
  smallLib = (await import(pathToFileURL(join(work, "node_modules/@size-limit/preset-small-lib/index.js")).href)).default;
  sizeLimit = (await import(pathToFileURL(join(work, "node_modules/size-limit/index.js")).href)).default;

  const versionOf = (name) => require(join(work, "node_modules", name, "package.json")).version;

  const imports = {
    lit: { lit: "{ LitElement, html }" },
    "lit+decorators": {
      lit: "{ LitElement, html }",
      "lit/decorators.js": "{ customElement, state }",
    },
    "@microsoft/fast-element": {
      "@microsoft/fast-element": "{ FASTElement, html, observable }",
    },
    hybrids: { hybrids: "{ html, define }" },
    "hybrids+store": { hybrids: "{ html, define, store }" },
    atomico: { atomico: "{ c, useProp }" },
    "@lume/element": { "@lume/element": "{ Element, element, numberAttribute }" },
    "@lume/element+solid-js/html": {
      "@lume/element": "{ Element, element, numberAttribute }",
      "solid-js/html": "html",
    },
    "web-component-base": { "web-component-base": "*" },
    "@stencil/core/internal/client": {
      "@stencil/core/internal/client": "{ proxyCustomElement, HTMLElement, h, Host }",
    },
  };

  const libraries = {};
  for (const [name, importMap] of Object.entries(imports)) {
    const [first] = Object.keys(importMap);
    const pkg = first.split("/").slice(0, first.startsWith("@") ? 2 : 1).join("/");
    libraries[name] = {
      version: versionOf(pkg),
      size: await measure(importMap),
      import: importMap,
    };
  }

  // Fair Stencil number: compile a minimal counter with the runtime inlined.
  const stencilDir = join(work, "stencil-counter");
  mkdirSync(join(stencilDir, "src/components/my-counter"), { recursive: true });
  writeFileSync(
    join(stencilDir, "package.json"),
    JSON.stringify(
      {
        name: "stencil-counter",
        private: true,
        packageManager: PACKAGE_MANAGER,
        scripts: { build: "stencil build" },
        dependencies: { "@stencil/core": versionOf("@stencil/core") },
      },
      null,
      2
    )
  );
  writeFileSync(
    join(stencilDir, "stencil.config.ts"),
    `import { Config } from '@stencil/core';
export const config: Config = {
  namespace: 'counter',
  outputTargets: [{
    type: 'dist-custom-elements',
    customElementsExportBehavior: 'single-export-module',
    externalRuntime: false,
    minify: true,
  }],
};
`
  );
  writeFileSync(
    join(stencilDir, "tsconfig.json"),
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
      2
    )
  );
  writeFileSync(
    join(stencilDir, "src/components/my-counter/my-counter.tsx"),
    `import { Component, State, h } from '@stencil/core';
@Component({ tag: 'my-counter', shadow: true })
export class MyCounter {
  @State() count: number = 0;
  private inc = () => { this.count = this.count + 1; };
  render() {
    return <button onClick={this.inc}>{this.count}</button>;
  }
}
`
  );
  writeFileSync(
    join(stencilDir, "src/index.ts"),
    `export { MyCounter } from './components/my-counter/my-counter';\n`
  );
  run("pnpm", ["install"], stencilDir);
  run("pnpm", ["build"], stencilDir);

  mkdirSync(join(stencilDir, "measure-entry"), { recursive: true });
  writeFileSync(
    join(stencilDir, "measure-entry/app.js"),
    `import { MyCounter } from "../dist/components/my-counter.js";\nconsole.log(MyCounter);\n`
  );
  const stencilCompiled = await measureFiles([join(stencilDir, "measure-entry/app.js")]);
  libraries["@stencil/core (compiled minimal counter)"] = {
    version: versionOf("@stencil/core"),
    size: stencilCompiled,
    note: "size-limit on a Stencil dist-custom-elements build with externalRuntime: false",
  };

  const jodsSizes = JSON.parse(readFileSync(join(root, "bench/sizes.json"), "utf8"));
  const report = {
    measured: new Date().toISOString().slice(0, 10),
    method: "size-limit 11.2.0 + @size-limit/preset-small-lib 11.2.0: esbuild minify + gzip",
    jods: {
      version: jodsSizes.version,
      "store + jods/element + jods/html": jodsSizes.apps["store + jods/element + jods/html"],
      "store + jods/element + jods/h": jodsSizes.apps["store + jods/element + jods/h"],
      "store + jods/element": jodsSizes.apps["store + jods/element"],
      note: "Every jods size includes a full store(). Other library sizes are component base + templating/reactivity only, except hybrids+store.",
      source: "bench/sizes.json",
    },
    libraries,
  };

  console.log(JSON.stringify(report, null, 2));
}

try {
  await main();
} finally {
  process.chdir(startDir);
  rmSync(work, { recursive: true, force: true });
}
