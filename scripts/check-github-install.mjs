#!/usr/bin/env node
/**
 * Simulates a GitHub-style install: package tree without `dist/`, then
 * `npm run prepare`. Fails if published entry points are still missing.
 */
import {
  cpSync,
  mkdtempSync,
  rmSync,
  existsSync,
  accessSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const tmp = mkdtempSync(join(tmpdir(), "jods-gh-install-"));

const skip = new Set([
  "node_modules",
  "dist",
  ".git",
  "docs",
  "coverage",
  ".turbo",
  "bench",
]);

function copyFiltered(src, dest) {
  cpSync(src, dest, {
    recursive: true,
    filter: (p) => {
      const rel = p.slice(src.length).replace(/^[/\\]/, "");
      const parts = rel.split(/[/\\]/).filter(Boolean);
      const top = parts[0];
      if (skip.has(top)) return false;
      return !parts.includes("node_modules") && !parts.includes("dist");
    },
  });
}

const required = [
  join("dist", "index.js"),
  join("dist", "index.d.ts"),
  join("dist", "live.js"),
  join("dist", "live.d.ts"),
  join("dist", "live-server.js"),
  join("dist", "live-server.d.ts"),
  join("dist", "element.js"),
  join("dist", "index.dev.js"),
  join("dist", "index.dev.cjs"),
  join("dist", "live.dev.js"),
  join("dist", "live.dev.cjs"),
  join("dist", "web.js"),
  join("dist", "web.d.ts"),
  join("dist", "web.dev.js"),
  join("dist", "web.dev.cjs"),
  join("dist", "html.dev.js"),
  join("dist", "html.dev.cjs"),
  join("dist", "batch.dev.js"),
  join("dist", "batch.dev.cjs"),
  join("dist", "stream.dev.js"),
  join("dist", "stream.dev.cjs"),
  join("dist", "html-hydrate.dev.js"),
  join("dist", "html-hydrate.dev.cjs"),
  join("dist", "element.dev.js"),
  join("dist", "element.dev.cjs"),
  join("dist", "element.d.ts"),
  join("dist", "engine.js"),
  join("dist", "engine.cjs"),
];

try {
  console.log("[check-github-install] staging copy without dist/ →", tmp);
  copyFiltered(root, tmp);

  if (existsSync(join(tmp, "dist"))) {
    console.error("staging still has dist/; filter failed");
    process.exit(1);
  }

  // Prefer pnpm (repo lockfile); fall back to npm with legacy peer deps.
  const pm = existsSync(join(root, "pnpm-lock.yaml")) ? "pnpm" : "npm";
  const installArgs =
    pm === "pnpm"
      ? ["install", "--ignore-scripts", "--frozen-lockfile=false"]
      : ["install", "--ignore-scripts", "--legacy-peer-deps"];

  console.log(`[check-github-install] ${pm} install (devDeps for build)…`);
  let r = spawnSync(pm, installArgs, {
    cwd: tmp,
    stdio: "inherit",
    shell: true,
    env: { ...process.env, npm_config_audit: "false", npm_config_fund: "false" },
  });
  if (r.status) process.exit(r.status ?? 1);

  console.log(`[check-github-install] ${pm} run prepare…`);
  r = spawnSync(pm, ["run", "prepare"], {
    cwd: tmp,
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  if (r.status) process.exit(r.status ?? 1);

  const missing = required.filter((rel) => {
    try {
      accessSync(join(tmp, rel));
      return false;
    } catch {
      return true;
    }
  });
  if (missing.length) {
    console.error(
      "[check-github-install] missing after prepare:\n",
      missing.map((m) => `  - ${m}`).join("\n")
    );
    console.error(
      "dist top-level:",
      existsSync(join(tmp, "dist"))
        ? readdirSync(join(tmp, "dist")).slice(0, 20).join(", ")
        : "(none)"
    );
    process.exit(1);
  }

  console.log("[check-github-install] ok - entry points present after prepare");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
