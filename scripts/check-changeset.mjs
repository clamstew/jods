#!/usr/bin/env node
/**
 * PR check: changes that touch published package code must include a changeset.
 * Docs/CI/test/internal-only PRs are skipped.
 *
 * Exits 1 when a changeset is required and missing (blocking in CI).
 * Exits 0 when a changeset is present or not required.
 *
 * Usage (CI):
 *   node scripts/check-changeset.mjs
 *
 * Env:
 *   GITHUB_BASE_REF / GITHUB_HEAD_REF — set by Actions on pull_request
 *   CHANGESET_CHECK_BASE — optional explicit base SHA/ref (default: origin/main)
 */

import { execSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { readFileSync, writeFileSync } from "node:fs";

const MARKER_START = "<!-- changeset-reminder -->";
const MARKER_END = "<!-- /changeset-reminder -->";

function run(cmd) {
  return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

let resolvedBase = null;

function changedFiles(base) {
  try {
    // Unshallow enough history for a three-dot diff against the PR base.
    run(`git fetch --no-tags --deepen=50 origin ${base} 2>/dev/null || git fetch --no-tags origin ${base} 2>/dev/null || true`);
  } catch {
    // ignore fetch failures; local compare may still work
  }

  const candidates = [`origin/${base}`, base, `refs/remotes/origin/${base}`];
  for (const ref of candidates) {
    try {
      run(`git rev-parse --verify ${ref}`);
      const files = run(`git diff --name-only ${ref}...HEAD`).split("\n").filter(Boolean);
      resolvedBase = ref;
      return files;
    } catch {
      // try next ref
    }
  }

  // Last resort: compare against the merge-base if GitHub provided SHAs.
  const baseSha = process.env.GITHUB_EVENT_PATH
    ? (() => {
        try {
          const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
          return event.pull_request?.base?.sha;
        } catch {
          return null;
        }
      })()
    : null;
  if (baseSha) {
    try {
      run(`git fetch --no-tags origin ${baseSha} 2>/dev/null || true`);
      const files = run(`git diff --name-only ${baseSha}...HEAD`).split("\n").filter(Boolean);
      resolvedBase = baseSha;
      return files;
    } catch {
      // fall through
    }
  }

  return [];
}

function isTestOnlyPath(f) {
  if (f.startsWith("src/__tests__/") || f.startsWith("bench/")) return true;
  return /\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)$/.test(f);
}

// Dev dependencies and test scripts do not change the published library.
// Any other package.json change, or an unreadable manifest, still needs a changeset.
function isInternalPackageChange() {
  if (!resolvedBase) return false;
  try {
    const mergeBase = run(`git merge-base ${resolvedBase} HEAD`);
    const before = JSON.parse(run(`git show ${mergeBase}:package.json`));
    const after = JSON.parse(run("git show HEAD:package.json"));
    const internalScript = (name) => name === "test" || name.startsWith("test:");
    for (const pkg of [before, after]) {
      delete pkg.devDependencies;
      if (pkg.scripts) {
        for (const name of Object.keys(pkg.scripts)) {
          if (internalScript(name)) delete pkg.scripts[name];
        }
      }
    }
    return isDeepStrictEqual(before, after);
  } catch {
    return false;
  }
}

function needsChangeset(files) {
  if (files.length === 0) return false;

  const skipPrefixes = [
    ".github/",
    ".changeset/",
    "docs/",
    "examples/",
    "assets/",
    "scripts/",
  ];
  const skipExact = new Set([
    "CONTRIBUTING.md",
    "README.md",
    "LICENSE",
    "KNIP-USAGE.md",
    "knip.json",
    "eslint.config.js",
    ".gitignore",
    ".size-limit.json",
  ]);
  const skipSuffixes = [".md", ".mdx"];

  const relevant = files.filter((f) => {
    if (skipExact.has(f)) return false;
    if (skipPrefixes.some((p) => f.startsWith(p))) return false;
    if (skipSuffixes.some((s) => f.endsWith(s))) return false;
    if (isTestOnlyPath(f)) return false;
    if (f === "package.json" && isInternalPackageChange()) return false;
    if (f.startsWith("src/") || f === "package.json" || f.startsWith("vite.")) {
      return true;
    }
    return false;
  });

  return relevant.length > 0;
}

function hasChangesetFile(files) {
  // Only count changeset markdown added/changed in this PR diff so a
  // pending release changeset on main does not silence reminders.
  return files.some(
    (f) =>
      f.startsWith(".changeset/") &&
      f.endsWith(".md") &&
      !f.endsWith("README.md")
  );
}

function buildComment({ missing, files }) {
  if (!missing) {
    return `${MARKER_START}
### Changeset check

Looks good — this PR includes a changeset (or only touches docs/CI/test/internal paths that do not require one).
${MARKER_END}`;
  }

  const sample = files.slice(0, 12).map((f) => `- \`${f}\``).join("\n");
  return `${MARKER_START}
### Changeset required

This PR changes published package code, but no changeset file was found under \`.changeset/\`.

Please run:

\`\`\`bash
pnpm changeset
\`\`\`

Docs-only, CI-only, test-only, and internal chore PRs can skip a changeset. This check **fails** when published package code changes without one.

Touched paths (sample):
${sample || "- (none listed)"}
${MARKER_END}`;
}

async function maybeComment(body) {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  const pr = process.env.GITHUB_EVENT_PATH
    ? (() => {
        try {
          const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
          return event.pull_request?.number;
        } catch {
          return null;
        }
      })()
    : null;

  if (!token || !repo || !pr) {
    console.log("Skipping PR comment (not in pull_request context or missing token).");
    console.log(body);
    return;
  }

  const [owner, name] = repo.split("/");
  const headers = {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "jods-changeset-check",
  };

  try {
    const listRes = await fetch(
      `https://api.github.com/repos/${owner}/${name}/issues/${pr}/comments?per_page=100`,
      { headers }
    );
    const comments = await listRes.json();
    if (!Array.isArray(comments)) {
      console.warn("Could not list comments", comments);
      return;
    }
    const existing = comments.find(
      (c) => typeof c.body === "string" && c.body.includes(MARKER_START)
    );
    if (existing) {
      const res = await fetch(existing.url, {
        method: "PATCH",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      console.log(res.ok ? `Updated comment ${existing.id}` : `Update failed: ${res.status}`);
    } else {
      const res = await fetch(
        `https://api.github.com/repos/${owner}/${name}/issues/${pr}/comments`,
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ body }),
        }
      );
      console.log(res.ok ? "Posted reminder comment" : `Post failed: ${res.status}`);
    }
  } catch (err) {
    console.warn("Comment step failed:", err.message);
  }
}

const base = process.env.CHANGESET_CHECK_BASE || process.env.GITHUB_BASE_REF || "main";
const files = changedFiles(base);
const required = needsChangeset(files);
const present = hasChangesetFile(files);
const missing = required && !present;

const summaryPath = process.env.GITHUB_STEP_SUMMARY;
const summary = missing
  ? `## Changeset check\n\n**Failed** — no changeset found for published-code changes. Run \`pnpm changeset\`.\n`
  : `## Changeset check\n\nOK — changeset present or not required for this diff.\n`;

if (summaryPath) {
  writeFileSync(summaryPath, summary, { flag: "a" });
}

console.log(summary);
await maybeComment(
  buildComment({
    missing,
    files: files.filter((f) => f.startsWith("src/") || f === "package.json" || f.startsWith(".changeset/")),
  })
);

process.exit(missing ? 1 : 0);
