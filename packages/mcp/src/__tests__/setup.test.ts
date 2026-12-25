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
        "hydrate",
        "i18n",
        "react",
        "preact",
      ])
    );
  });

  it("recommends jods/html/hydrate and jods/i18n when asked", () => {
    const result = planJodsSetup({
      answers: { hydrate: true, i18n: true, persist: true },
    });
    if (result.mode !== "plan") throw new Error("expected plan");
    expect(result.helper).toBe("jods/html/hydrate");
    expect(result.code).toContain('from "jods/html/hydrate"');
    expect(result.code).toContain('from "jods/i18n"');
    expect(result.examples).toEqual(expect.arrayContaining(["hydrate", "i18n", "persist"]));
    expect(result.gzip).toContain("jods/html/hydrate");
    expect(result.gzip).toContain("jods/i18n");
  });

  it("does not recommend hydrate examples for a React app", () => {
    const result = planJodsSetup({ answers: { hydrate: true, react: true } });
    if (result.mode !== "plan") throw new Error("expected plan");
    expect(result.helper).toBe("jods/react");
    expect(result.examples).not.toContain("hydrate");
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
    // The lean entry, and before history(): else Undo removes what was loaded.
    expect(result.code).toContain('import { persist } from "jods/persist/local"');
    expect(result.code.indexOf("persist(counter")).toBeLessThan(result.code.indexOf("history(counter)"));
  });

  it.each([{ templateStyle: "html-first" as const }, { list: false }])("uses jods/html for %j", (answers) => {
    const result = planJodsSetup({ answers });
    if (result.mode !== "plan") throw new Error("expected plan");
    expect(result.helper).toBe("jods/html");
    expect(result.code).toContain("jods/html");
  });
});
