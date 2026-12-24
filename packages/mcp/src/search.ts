import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** One section of the docs, as `scripts/build-search-index.mjs` writes it. */
export interface DocSection {
  /** Page and anchor, for example `guides/web-components#props`. */
  id: string;
  title: string;
  /** The page title and the heading above this one. */
  trail: string;
  /** Words and questions that people use for this section. */
  words: string;
  text: string;
}

export interface DocHit {
  id: string;
  score: number;
}

const STOP = new Set(
  "a an and are as at be but by can could did do does for from get got had has have how i if in into is it its itself just let lets like make me my of on or our should so some something such than that the their them then there these they this those to too up us use used using want was we what when where which while who why will with without would you your jods".split(
    " "
  )
);

/** Cuts the usual English endings, so that "saving" finds "save". */
function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  if (/([bdgklmnprt])\1$/.test(w) && w.length > 4) w = w.slice(0, -1);
  if (w.length > 4 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

/** Words that mean the same in questions about an app. The first one is used for all. */
const SAME = new Map<string, string>();
for (const group of [
  "reload refresh f5",
  "save persist remember retain",
  "undo revert rollback",
  "delete remove clear erase wipe",
  "change update modify edit mutate alter",
  "listen watch observe subscribe",
  "stop cancel unsubscribe detach",
  "error exception fail failure crash throw",
  "user visitor customer people person someone",
  "server backend",
  "language locale german french spanish translation translate",
  "size weight heavy kilobyte kb bytes",
  "fast speed performance slow lag janky sluggish",
  "input textarea textbox",
  "focus cursor caret",
  "show display render draw paint",
  "component widget",
  "check validate verify valid",
  "secret password token credential private sensitive",
  "connection wifi network internet offline",
  "compare versus vs better",
  "calculate compute derive recalculate",
  "live realtime",
  "group batch transaction",
  "tab window",
  "css style",
  "list row",
  "copy clone snapshot",
  "javascript js",
  "typescript type",
]) {
  const [first, ...rest] = group.split(" ").map(stem);
  for (const word of rest) SAME.set(word, first);
}

function normal(word: string): string {
  const w = stem(word);
  return SAME.get(w) ?? w;
}

export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const [raw] of text.normalize("NFKD").matchAll(/[A-Za-z][A-Za-z0-9]*|\d+/g)) {
    const whole = raw.toLowerCase();
    if (!STOP.has(whole)) out.push(normal(whole));
    // "useJods" is also found by "jods", "onUpdate" by "update".
    const parts = raw.split(/(?<=[a-z0-9])(?=[A-Z])/);
    if (parts.length > 1)
      for (const part of parts) {
        const word = part.toLowerCase();
        if (!STOP.has(word)) out.push(normal(word));
      }
  }
  return out;
}

const FIELDS: Array<[keyof Omit<DocSection, "id">, weight: number, b: number]> = [
  ["title", 4, 0.3],
  ["trail", 1, 0.3],
  ["words", 3, 0.4],
  ["text", 0.5, 0.7],
];
const K1 = 1.2;

/** Keyword search (BM25F): rare words count more, long sections count less. */
export class DocSearch {
  readonly #sections: DocSection[];
  readonly #postings = new Map<string, Map<number, number>>();

  constructor(sections: DocSection[]) {
    this.#sections = sections;
    for (const [field, weight, b] of FIELDS) {
      const docs = sections.map((section) => tokenize(section[field] ?? ""));
      const average = docs.reduce((sum, words) => sum + words.length, 0) / docs.length || 1;
      docs.forEach((words, doc) => {
        const share = weight / (1 - b + (b * words.length) / average);
        for (const word of words) {
          let posting = this.#postings.get(word);
          if (!posting) this.#postings.set(word, (posting = new Map()));
          posting.set(doc, (posting.get(doc) ?? 0) + share);
        }
      });
    }
  }

  search(question: string, limit = 3): DocHit[] {
    const scores = new Map<number, number>();
    const total = this.#sections.length;
    for (const word of new Set(tokenize(question))) {
      const posting = this.#postings.get(word);
      if (!posting) continue;
      const idf = Math.log(1 + (total - posting.size + 0.5) / (posting.size + 0.5));
      for (const [doc, tf] of posting)
        scores.set(doc, (scores.get(doc) ?? 0) + (idf * tf * (K1 + 1)) / (tf + K1));
    }
    return [...scores]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, limit)
      .map(([doc, score]) => ({ id: this.#sections[doc].id, score }));
  }

  section(id: string): DocSection | undefined {
    return this.#sections.find((section) => section.id === id);
  }
}

/** Cuts at the end of a line, and closes an open code block. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const end = cut.slice(0, Math.max(cut.lastIndexOf("\n"), max / 2));
  const open = (end.match(/^\s*```/gm) ?? []).length % 2 === 1;
  return `${end}${open ? "\n```" : ""}\n[…]`;
}

export function formatHits(search: DocSearch, hits: DocHit[], maxChars = 1200): string {
  if (!hits.length) return "Nothing found. Try other words, or read https://jods.run/llms.txt.";
  return hits
    .map(({ id }) => {
      const section = search.section(id)!;
      const from = section.trail ? `${section.trail} > ${section.title}` : section.title;
      return `# ${from}\nhttps://jods.run/${id}\n\n${shorten(section.text, maxChars)}`;
    })
    .join("\n\n---\n\n");
}

let cached: DocSearch | undefined;

/** Reads the index on the first question, so a server that nobody asks pays nothing. */
export function searchJodsDocs({ question, limit = 3 }: { question: string; limit?: number }): string {
  cached ??= new DocSearch(
    JSON.parse(readFileSync(fileURLToPath(new URL("./search-index.json", import.meta.url)), "utf8"))
  );
  return formatHits(cached, cached.search(question, limit));
}
