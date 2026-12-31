import { describe, expect, it } from "vitest";
import { getJodsExample } from "../examples.js";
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
        "react",
        "preact",
      ])
    );
  });

  it("returns a starter, examples and sizes for what was asked", () => {
    const result = planJodsSetup({
      answers: { templateStyle: "smallest", list: true, persist: true, history: true },
    });
    if (result.mode !== "plan") throw new Error("expected plan");
    expect(result.helper).toBe("jods/h");
    expect(result.code).toContain('from "jods/h"');
    expect(result.examples).toEqual(["jods/list", "history", "persist"]);
    for (const topic of result.examples) expect(getJodsExample({ topic }).code).toBeTruthy();
    expect(result.gzip).toContain("jods/list adds ");
    expect(result.code).toContain('import { persist } from "jods/persist"');
    expect(result.code).toContain('persist(counter, "counter");');
  });

  it("takes both from jods/live for a store that is saved and shared", () => {
    const both = planJodsSetup({ answers: { persist: true, sync: true } });
    expect(both.code).toContain('import { persist, sync } from "jods/live"');
    expect(both.code).toContain('sync(counter, "/live")');
    expect(planJodsSetup({ answers: { sync: true } }).code).toContain('import { sync } from "jods/live"');
    if (both.mode !== "plan") throw new Error("expected plan");
    expect(both.examples).toEqual(["persist", "live"]);
    expect(String(both.gzip).split("jods/live adds ")).toHaveLength(2);
  });

  it.each([{ templateStyle: "html-first" as const }, { list: false }])("uses jods/html for %j", (answers) => {
    const result = planJodsSetup({ answers });
    if (result.mode !== "plan") throw new Error("expected plan");
    expect(result.helper).toBe("jods/html");
    expect(result.code).toContain("jods/html");
  });
});
