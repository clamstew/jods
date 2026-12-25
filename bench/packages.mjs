// What the benchmarks compare. Everything comes from npm, so it is what people install.
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

export const folder = join(tmpdir(), "jods-bench");

const packages = {
  jods: "npm:jods@latest",
  "jods-3.4": "npm:jods@3.4.0",
  "jods-4.0": "npm:jods@4.0.1",
  "jods-4.4": "npm:jods@4.4.0",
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
  return Object.fromEntries(
    Object.keys(packages).map((name) => {
      const file = join(folder, "node_modules", name, "package.json");
      if (!existsSync(file)) throw new Error(`${name} is not installed`);
      return [name, JSON.parse(readFileSync(file, "utf8")).version];
    })
  );
}

export const need = createRequire(join(folder, "package.json"));

export const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
};
