#!/usr/bin/env node
/**
 * Non-blocking reminder: PRs that touch published source should include a
 * changeset. Docs/CI/chore-only PRs are skipped. Always exits 0.
 *
 * Usage (CI):
 *   node scripts/check-changeset.mjs
 *
 * Env:
 *   GITHUB_BASE_REF / GITHUB_HEAD_REF — set by Actions on pull_request
 *   CHANGESET_CHECK_BASE — optional explicit base SHA/ref (default: origin/main)
 */

import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const MARKER_START = "<!-- changeset-reminder -->";
const MARKER_END = "<!-- /changeset-reminder -->";

function run(cmd) {
  return execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function changedFiles(base) {
  try {
    run(`git fetch origin ${base} --depth=1 2>/dev/null || true`);
  } catch {
    // ignore fetch failures; local compare may still work
  }
  const ref = `origin/${base}`;
  try {
    return run(`git diff --name-only ${ref}...HEAD`).split("\n").filter(Boolean);
  } catch {
    try {
      return run(`git diff --name-only ${base}...HEAD`).split("\n").filter(Boolean);
    } catch {
      return [];
    }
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
    // Allow markdown anywhere as docs-only
    if (skipSuffixes.some((s) => f.endsWith(s))) return false;
    // Published package surface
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

Looks good — this PR includes a changeset (or only touches docs/CI/chore paths that do not require one).
${MARKER_END}`;
  }

  const sample = files.slice(0, 12).map((f) => `- \`${f}\``).join("\n");
  return `${MARKER_START}
### Changeset reminder

This PR looks like it changes published package code, but no changeset file was found under \`.changeset/\`.

Please run:

\`\`\`bash
pnpm changeset
\`\`\`

Docs-only / CI-only PRs can ignore this. This check is **non-blocking**.

Touched paths (sample):
${sample || "- (none listed)"}
${MARKER_END}`;
}

function maybeComment(body) {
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

  const listUrl = `https://api.github.com/repos/${owner}/${name}/issues/${pr}/comments?per_page=100`;

  fetch(listUrl, { headers })
    .then((r) => r.json())
    .then(async (comments) => {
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
    })
    .catch((err) => {
      console.warn("Comment step failed (non-blocking):", err.message);
    });
}

const base = process.env.CHANGESET_CHECK_BASE || process.env.GITHUB_BASE_REF || "main";
const files = changedFiles(base);
const required = needsChangeset(files);
const present = hasChangesetFile(files);
const missing = required && !present;

const summaryPath = process.env.GITHUB_STEP_SUMMARY;
const summary = missing
  ? `## Changeset reminder\n\nNo changeset found for published-code changes. Please run \`pnpm changeset\`. (Non-blocking.)\n`
  : `## Changeset check\n\nOK — changeset present or not required for this diff.\n`;

if (summaryPath) {
  writeFileSync(summaryPath, summary, { flag: "a" });
}

console.log(summary);
maybeComment(buildComment({ missing, files: files.filter((f) => f.startsWith("src/") || f === "package.json") }));

// Always succeed — reminder only.
process.exit(0);
