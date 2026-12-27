#!/usr/bin/env node
/**
 * Every English docs page must exist in Spanish and French, with the same
 * heading count and the same explicit {#anchor} IDs.
 *
 * Usage:
 *   node scripts/check-docs-parity.mjs
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const englishRoot = join(root, "docs/docs");
const locales = [
  ["es", join(root, "docs/i18n/es/docusaurus-plugin-content-docs/current")],
  ["fr", join(root, "docs/i18n/fr/docusaurus-plugin-content-docs/current")],
];

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(join(dir, entry.name))
      : entry.name.endsWith(".md")
        ? [join(dir, entry.name)]
        : []
  );
}

function withoutFences(text) {
  return text.replace(/^```[\s\S]*?^```/gm, "");
}

function headingCount(text) {
  return [...withoutFences(text).matchAll(/^#{1,6} .+$/gm)].length;
}

function anchors(text) {
  return [...withoutFences(text).matchAll(/\{#([A-Za-z0-9_-]+)\}/g)]
    .map((match) => match[1])
    .sort();
}

const failures = [];
const englishFiles = walk(englishRoot)
  .map((file) => relative(englishRoot, file))
  .sort();

for (const [locale, localeRoot] of locales) {
  if (!existsSync(localeRoot)) {
    failures.push(`${locale}: missing ${relative(root, localeRoot)}`);
    continue;
  }

  const localeFiles = walk(localeRoot)
    .map((file) => relative(localeRoot, file))
    .sort();

  for (const file of englishFiles) {
    if (!existsSync(join(localeRoot, file))) {
      failures.push(`${locale}: missing ${file}`);
    }
  }
  for (const file of localeFiles) {
    if (!englishFiles.includes(file)) {
      failures.push(`${locale}: extra ${file}`);
    }
  }

  for (const file of englishFiles) {
    const translatedPath = join(localeRoot, file);
    if (!existsSync(translatedPath)) continue;

    const english = readFileSync(join(englishRoot, file), "utf8");
    const translated = readFileSync(translatedPath, "utf8");
    const englishHeadings = headingCount(english);
    const translatedHeadings = headingCount(translated);
    if (englishHeadings !== translatedHeadings) {
      failures.push(
        `${locale} ${file}: heading count ${englishHeadings} vs ${translatedHeadings}`
      );
    }

    const englishAnchors = anchors(english).join(",");
    const translatedAnchors = anchors(translated).join(",");
    if (englishAnchors !== translatedAnchors) {
      failures.push(
        `${locale} ${file}: anchors [${englishAnchors}] vs [${translatedAnchors}]`
      );
    }
  }
}

if (failures.length) {
  console.error("check-docs-parity failed:\n" + failures.join("\n"));
  process.exit(1);
}

console.log("check-docs-parity: ok");
