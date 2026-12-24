#!/usr/bin/env node
/**
 * Writes a Markdown size-limit report to GITHUB_STEP_SUMMARY (CI)
 * or stdout (local). Expects size-limit --json on stdin, or reads
 * from the first CLI argument path.
 */
import { readFileSync, appendFileSync } from "node:fs";
import { formatSize } from "./sizes/text.mjs";

const formatBytes = (n) => (n == null ? "—" : formatSize(n));

function loadResults() {
  const arg = process.argv[2];
  const raw = (arg ? readFileSync(arg, "utf8") : readFileSync(0, "utf8")).trim();
  if (!raw) {
    throw new Error("size-limit produced no JSON output");
  }
  return JSON.parse(raw);
}

const results = loadResults();
const lines = [
  "## Bundle size (minified + gzip)",
  "",
  "| Entry | Size | Limit | Status |",
  "| --- | ---: | ---: | --- |",
];

for (const row of results) {
  const status = row.passed ? "✅ under budget" : "❌ over budget";
  lines.push(
    `| ${row.name} | ${formatBytes(row.size)} | ${formatBytes(row.sizeLimit)} | ${status} |`
  );
}

lines.push(
  "",
  "_Budgets live in `.size-limit.json`. Update a limit there after intentional size changes._",
  ""
);

const markdown = lines.join("\n");
const summaryPath = process.env.GITHUB_STEP_SUMMARY;

if (summaryPath) {
  appendFileSync(summaryPath, markdown);
}

process.stdout.write(markdown);
