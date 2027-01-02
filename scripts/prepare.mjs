#!/usr/bin/env node
/**
 * GitHub / git installs do not include `dist/` (`files: ["dist"]` + gitignore).
 * `prepublishOnly` only runs for npm publish, not for `github:owner/repo#sha`.
 * Build here when entry points are missing so consumers can resolve `jods` /
 * `jods/element` after install.
 */
import { accessSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const entries = [
  join(root, "dist", "index.js"),
  join(root, "dist", "element.js"),
  join(root, "dist", "element.dev.js"),
  join(root, "dist", "index.dev.js"),
  join(root, "dist", "live.dev.js"),
  join(root, "dist", "web.dev.js"),
  join(root, "dist", "html.dev.js"),
  join(root, "dist", "batch.dev.js"),
  join(root, "dist", "stream.dev.js"),
  join(root, "dist", "html-hydrate.dev.js"),
  join(root, "dist", "engine.js"),
];

function hasDist() {
  try {
    for (const p of entries) accessSync(p);
    return true;
  } catch {
    return false;
  }
}

if (hasDist()) {
  process.exit(0);
}

console.log("[jods] dist/ missing, running build (GitHub/git install)…");
const r = spawnSync("npm", ["run", "build"], {
  cwd: root,
  stdio: "inherit",
  shell: true,
  env: process.env,
});
process.exit(r.status ?? 1);
