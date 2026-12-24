import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { JODS_VERSION, SUBPATHS } from "../constants.js";
import { agentPage } from "../page.js";
import { EXAMPLE_TOPICS, getJodsExample } from "../examples.js";

// run-examples.test.ts checks that the code works.
describe("get_jods_example", () => {
  it("gives the whole app without a topic", () => {
    expect(getJodsExample().topic).toBe("app");
  });

  it("settles in its first answer what agents guess wrong", () => {
    const { code, notes } = getJodsExample();
    const text = `${code}\n${notes.join("\n")}`;
    for (const point of [
      "class TodoApp extends JodsElement",
      'from "jods/element"',
      'from "jods/html"',
      'persist(todos, "todos"',
      "without () or .value",
      JODS_VERSION.startsWith("4.5.") ? "todosHistory.back()" : "todosHistory.undo()",
      "todos.items.push(",
      "key=${",
      "no preventDefault()",
    ]) {
      expect(text).toContain(point);
    }
  });

  it("makes the page for agents from the first answer", () => {
    const page = agentPage();
    expect(page).toContain(getJodsExample({}, "repo").code);
    // The package it ships in has the new names, and types for `e`. No number to keep up to date.
    expect(page).not.toMatch(/\.back\(|\.forward\(|canBack|canForward|e: any|jods@?\s?\d/);
    for (const subpath of SUBPATHS) expect(page).toContain(subpath);
    // Every session pays for it: about 1,000 tokens.
    expect(page.length).toBeLessThan(4400);
    expect(
      readFileSync("../../USAGE.md", "utf8"),
      "run: pnpm build && node scripts/write-page.mjs"
    ).toBe(page);
  });

  it.each(SUBPATHS)("has an example for %s that imports it", (subpath) => {
    const { code, notes } = getJodsExample({ topic: subpath });
    expect(`${code}\n${notes.join("\n")}`).toContain(subpath);
    expect(getJodsExample({ subpath }).code).toBe(code);
  });

  it("shows jods/persist/local for saved state", () => {
    expect(getJodsExample({ topic: "persist" }).subpath).toBe("jods/persist/local");
    expect(getJodsExample({ topic: "jods/persist" }).subpath).toBe("jods/persist");
  });

  it("never needs preventDefault(), or a define() inside the class", () => {
    for (const topic of EXAMPLE_TOPICS) {
      expect(getJodsExample({ topic }).code).not.toMatch(/preventDefault|this\.define/);
    }
  });

  it("has no optional parentheses in short functions", () => {
    for (const topic of EXAMPLE_TOPICS) {
      expect(getJodsExample({ topic }).code, topic).not.toMatch(/\((\w+)\) =>|=> \([\w.]+ = /);
    }
  });

  it("rejects unknown topics, and names the ones there are", () => {
    for (const topic of ["unknown-topic", "__proto__", "constructor", "toString"]) {
      expect(() => getJodsExample({ topic })).toThrow(/Unknown topic .* app, store/);
    }
  });
});
