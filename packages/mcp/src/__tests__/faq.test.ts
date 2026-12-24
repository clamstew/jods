import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getJodsFaq } from "../faq.js";

const list = getJodsFaq();
const ids = [...list.matchAll(/^([\w-]+): /gm)].map(([, id]) => id);

describe("get_jods_faq", () => {
  it("lists every question of the docs page once, and stays cheap", () => {
    const page = readFileSync("../../docs/docs/faq.md", "utf8");
    expect(ids).toHaveLength(page.match(/^### /gm)!.length);
    expect(new Set(ids).size).toBe(ids.length);
    // About 1,450 tokens
    expect(list.length).toBeLessThan(6500);
  });

  it("answers each id, with links that work outside the docs", () => {
    for (const id of ids) {
      const answer = getJodsFaq({ id });
      expect(answer.length, id).toBeGreaterThan(80);
      for (const [, link] of answer.matchAll(/\]\(([^)]*)\)/g))
        expect(link, id).toMatch(/^https:/);
      expect(answer, id).not.toMatch(/jods\.run\/[^)\s]*(index|\.md)\b/);
    }
    expect(getJodsFaq({ id: "wrong-item" })).toContain(
      "(https://jods.run/guides/web-components#props-or-state)",
    );
  });

  it("shows the list when the id is wrong", () => {
    expect(() => getJodsFaq({ id: "undo" })).toThrow(
      /No question has the id "undo"[^]*add-undo: /,
    );
  });
});
