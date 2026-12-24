// Splits the English docs into sections and writes the data for `search_jods_docs`.
//
//   node scripts/build-search-index.mjs            write dist/search-index.json
//   node scripts/build-search-index.mjs --stale    list sections whose words are missing or out of date
//   node scripts/build-search-index.mjs --stamp    mark all words as written for the current text
//
// `search-words.json` holds the words and questions people use for a section.
// Each entry has a hash of the text it was written for, so a changed section shows up in `--stale`.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const DOCS = here("../../../docs/docs");
const WORDS = here("../search-words.json");
const OUT = here("../dist/search-index.json");

// The same pages that docs/docusaurus.config.ts leaves out of llms.txt.
const SKIP = /^(future-improvements\/|emoji-standards\.md$)/;

function pages(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return pages(path);
      return /\.mdx?$/.test(entry.name) ? [path] : [];
    });
}

function plain(heading) {
  return heading
    .replace(/\s*\{#[\w-]+\}\s*$/, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*|`/g, "")
    .trim();
}

/** The same anchors as the docs site (github-slugger). */
function slug(heading, seen) {
  const base = heading
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replace(/ /g, "-");
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count ? `${base}-${count}` : base;
}

export function splitPage(page, source) {
  const body = source.replace(/^---\n[\s\S]*?\n---\n/, "");
  const front = /^---\n([\s\S]*?)\n---\n/.exec(source)?.[1] ?? "";
  const pageTitle =
    /^title:\s*["']?(.*?)["']?\s*$/m.exec(front)?.[1] ??
    plain(/^# (.*)$/m.exec(body)?.[1] ?? page);
  const seen = new Map();
  const sections = [{ id: page, title: pageTitle, trail: "", lines: [] }];
  let parent = "";
  let fence = "";
  for (const line of body.split("\n")) {
    const mark = /^\s*(```+|~~~+)/.exec(line)?.[1];
    if (mark && !fence) fence = mark;
    else if (mark && mark.startsWith(fence)) fence = "";
    const heading = fence || mark ? null : /^(#{1,6}) +(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const title = plain(heading[2]);
      const anchor = /\{#([\w-]+)\}\s*$/.exec(heading[2])?.[1] ?? slug(title, seen);
      if (level === 1) continue;
      if (level < 4) {
        if (level === 2) parent = title;
        sections.push({
          id: `${page}#${anchor}`,
          title,
          trail: [pageTitle, level === 3 ? parent : ""].filter(Boolean).join(" > "),
          lines: [],
        });
        continue;
      }
    }
    if (!fence && /^(import|export) .*(from|=) /.test(line)) continue;
    sections[sections.length - 1].lines.push(line);
  }
  return sections
    .map(({ lines, ...section }) => ({
      ...section,
      text: lines.join("\n").replace(/<!--[\s\S]*?-->/g, "").replace(/\n{3,}/g, "\n\n").trim(),
    }))
    .filter((section) => section.text);
}

export function readSections(docs = DOCS) {
  return pages(docs).flatMap((path) => {
    const file = relative(docs, path).split(sep).join("/");
    if (SKIP.test(file)) return [];
    const page = file.replace(/\.mdx?$/, "").replace(/(^|\/)index$/, "");
    return splitPage(page, readFileSync(path, "utf8"));
  });
}

/** Spaces, links and numbers do not change what people ask, so they do not make words stale. */
export function hashOf(section) {
  const text = `${section.title}\n${section.text}`.replace(/\]\([^)]*\)/g, "]").replace(/[\d\s]+/g, " ");
  return createHash("sha256").update(text).digest("hex").slice(0, 8);
}

export function readWords(path = WORDS) {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function findStale(sections, words) {
  const ids = new Set(sections.map((section) => section.id));
  return {
    missing: sections.filter((s) => !words[s.id]).map((s) => s.id),
    changed: sections.filter((s) => words[s.id] && words[s.id][0] !== hashOf(s)).map((s) => s.id),
    removed: Object.keys(words).filter((id) => !ids.has(id)),
  };
}

function main(option) {
  const sections = readSections();
  const words = readWords();
  if (option === "--stale") {
    const stale = findStale(sections, words);
    for (const [kind, ids] of Object.entries(stale)) for (const id of ids) console.log(`${kind}\t${id}`);
    process.exitCode = Object.values(stale).some((ids) => ids.length) ? 1 : 0;
    return;
  }
  if (option === "--stamp") {
    const next = {};
    for (const s of sections) if (words[s.id]) next[s.id] = [hashOf(s), words[s.id][1]];
    const lines = Object.entries(next).map(([id, value]) => `${JSON.stringify(id)}: ${JSON.stringify(value)}`);
    writeFileSync(WORDS, `{\n${lines.join(",\n")}\n}\n`);
    return;
  }
  // Old words still help more than none, so a stale section keeps them.
  const index = sections.map((s) => ({ ...s, words: words[s.id]?.[1] ?? "" }));
  mkdirSync(here("../dist"), { recursive: true });
  writeFileSync(OUT, JSON.stringify(index));
  console.log(`search index: ${index.length} sections`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv[2]);
