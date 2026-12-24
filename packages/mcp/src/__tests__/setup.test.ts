import { describe, expect, it } from "vitest";
import { planJodsSetup } from "../setup.js";

describe("plan_jods_setup", () => {
  it("returns standardized questions when called without preferences", () => {
    const result = planJodsSetup({});
    expect(result.mode).toBe("questions");
    if (result.mode !== "questions") throw new Error("expected questions");
    const ids = result.questions.map((question) => question.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "templateStyle",
        "list",
        "history",
        "persist",
        "sync",
        "stream",
        "batch",
        "react",
        "preact",
      ])
    );
  });

  it("returns imports, gzip budget, and a starter for smallest style", () => {
    const result = planJodsSetup({
      answers: { templateStyle: "smallest", list: true, persist: true },
    });
    expect(result.mode).toBe("plan");
    if (result.mode !== "plan") throw new Error("expected plan");
    expect(result.helper).toBe("jods/h");
    expect(result.imports.join("\n")).toContain("jods/h");
    expect(result.imports.join("\n")).toContain("jods/list");
    expect(result.imports.join("\n")).toContain("jods/persist");
    expect(result.bundle.totalBytes).toBeGreaterThan(0);
    expect(result.bundle.totalFormatted).toMatch(/kB|B/);
    expect(result.starter).toContain("jods/h");
    expect(result.hydrate).toMatch(/static hydrate = true/);
  });

  it.each([{ templateStyle: "html-first" as const }, { list: false }])("uses jods/html for %j", (answers) => {
    const result = planJodsSetup({ answers });
    if (result.mode !== "plan") throw new Error("expected plan");
    expect(result.helper).toBe("jods/html");
    expect(result.starter).toContain("jods/html");
  });
});
