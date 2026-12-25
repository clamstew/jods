// What the benchmarks compare. Everything comes from npm, so it is what people install.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

/** `node bench/run.mjs 21 --next`: only the page, with this repository's own build next to jods 4.9.1. */
export const next = process.argv.includes("--next");
export const folder = join(tmpdir(), next ? "jods-bench-next" : "jods-bench");

const packages = next ? {
  "jods-4.9": "npm:jods@4.9.1",
  preact: "latest",
  "@preact/signals": "latest",
  esbuild: "latest",
  "playwright-core": "latest",
} : {
  jods: "npm:jods@latest",
  "jods-3.4": "npm:jods@3.4.0",
  "jods-4.0": "npm:jods@4.0.1",
  "jods-4.10": "npm:jods@4.10.0",
  // valtio-reactive 0.2.0 does not run with the alpha of Valtio 3.
  valtio: "^2.3.2",
  "valtio-reactive": "latest",
  zustand: "latest",
  preact: "latest",
  "@preact/signals": "latest",
  "@preact/signals-core": "latest",
  lit: "latest",
  // The tools for the page: they stay out of this repository's own packages.
  esbuild: "latest",
  "playwright-core": "latest",
};

/** Installs the packages in a folder outside this repository, and returns their versions. */
export function install() {
  // An older install would stay: npm keeps what its lockfile says, also for "latest".
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "package.json"), JSON.stringify({ private: true, type: "module", dependencies: packages }));
  execFileSync("npm", ["install", "--no-audit", "--no-fund", "--prefer-online", "--legacy-peer-deps"], { cwd: folder, stdio: ["ignore", "ignore", "inherit"] });
  if (next) {
    // The files that would be published. Run `pnpm build` first.
    const root = join(import.meta.dirname, ".."), to = join(folder, "node_modules/jods-next");
    if (!existsSync(join(root, "dist/index.js"))) throw new Error("no dist/: run pnpm build first");
    mkdirSync(to);
    cpSync(join(root, "package.json"), join(to, "package.json"));
    cpSync(join(root, "dist"), join(to, "dist"), { recursive: true });
  }
  const versions = Object.fromEntries(
    Object.keys(packages).map((name) => {
      const file = join(folder, "node_modules", name, "package.json");
      if (!existsSync(file)) throw new Error(`${name} is not installed`);
      return [name, JSON.parse(readFileSync(file, "utf8")).version];
    })
  );
  if (next) versions["jods-next"] = execFileSync("git", ["rev-parse", "HEAD"], { cwd: import.meta.dirname, encoding: "utf8" }).trim();
  return versions;
}

export const need = createRequire(join(folder, "package.json"));

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
};
