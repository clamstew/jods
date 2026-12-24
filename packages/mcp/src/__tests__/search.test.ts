import { describe, expect, it } from "vitest";
// @ts-expect-error a plain script without types
import { findStale, hashOf, readSections, readWords, splitPage } from "../../scripts/build-search-index.mjs";
import { DocSearch, formatHits, tokenize, type DocSection } from "../search.js";

const words: Record<string, [string, string]> = readWords();
const sections: DocSection[] = readSections().map((section: DocSection) => ({
  ...section,
  words: words[section.id]?.[1] ?? "",
}));
const search = new DocSearch(sections);

describe("docs search", () => {
  it("splits a page at its headings and leaves code alone", () => {
    const page = "---\ntitle: Page\n---\nIntro\n## One\n```bash\n# not a heading\n```\n### One\ntext\n## Own {#mine}\nx";
    expect(splitPage("p", page).map((s: DocSection) => [s.id, s.trail])).toEqual([
      ["p", ""],
      ["p#one", "Page"],
      ["p#one-1", "Page > One"],
      ["p#mine", "Page"],
    ]);
  });

  it("finds other forms and parts of a word", () => {
    expect(tokenize("saving")).toEqual(tokenize("saved"));
    expect(tokenize("onUpdate")).toContain(tokenize("updates")[0]);
  });

  it.each([
    ["take back the last change", "time-travel-debugging"],
    ["keep my data after a page refresh", "state-persistence"],
    ["show prices in euro", "i18n"],
  ])("answers %s", (question, page) => {
    expect(search.search(question).map((hit) => hit.id.split("#")[0])).toContain(page);
  });

  it("keeps the answer short, and says when there is none", () => {
    const text = formatHits(search, search.search("persist options"), 500);
    expect(text.length).toBeLessThan(2000);
    expect(text).toContain("https://jods.run/");
    expect(formatHits(search, search.search("zzzz"))).toMatch(/^Nothing found/);
  });

  it("notices a changed, a new and a removed section", () => {
    const [a, b] = sections;
    const known = { [a.id]: [hashOf(a), "x"], gone: ["0", "x"] };
    expect(findStale([a, b], known)).toEqual({ missing: [b.id], changed: [], removed: ["gone"] });
    expect(findStale([{ ...a, text: "Other" }], known).changed).toEqual([a.id]);
  });
});
