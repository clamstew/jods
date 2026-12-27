import { describe, expect, it } from "vitest";
import { ROLE_RULES } from "../constants.js";
import { EXAMPLE_TOPICS } from "../examples.js";
import { recommendJodsPattern, ROLES, type PatternRole } from "../pattern.js";

describe("recommend_jods_pattern", () => {
  it("defaults to jods/html", () => {
    const result = recommendJodsPattern();
    expect(result.helper).toBe("jods/html");
    expect(result.gzip).toMatch(/^about \d+\.\d+ kB: store .* kB, jods\/element adds .* kB, jods\/html adds .* kB$/);
    expect(result.rules.join(" ")).toMatch(/already one render/);
  });

  it("names an example that exists for every role", () => {
    for (const role of ROLES) {
      expect(EXAMPLE_TOPICS, role).toContain(recommendJodsPattern({ role }).example);
    }
    const named = Object.values(ROLE_RULES).flat().join(" ").matchAll(/\(example: (\w+)\)/g);
    for (const [, topic] of named) expect(EXAMPLE_TOPICS).toContain(topic);
  });

  it("gives a role its own rules", () => {
    const rules = (role: PatternRole) => recommendJodsPattern({ role }).rules.join(" ");
    expect(rules("form")).toMatch(/type="button"/);
    expect(rules("list")).toMatch(/one component per row/);
    expect(rules("layout")).not.toMatch(/type="button"|per row/);
  });

  it("picks html for forms and element for canvas", () => {
    expect(recommendJodsPattern({ role: "form" }).helper).toBe("jods/html");
    expect(recommendJodsPattern({ role: "modal" }).helper).toBe("jods/html");
    expect(recommendJodsPattern({ role: "canvas" }).helper).toBe("jods/element");
    expect(recommendJodsPattern({ role: "leaf" }).helper).toBe("jods/element");
  });

  it("tells list roles to use keys", () => {
    const result = recommendJodsPattern({ role: "list" });
    expect(result.helper).toBe("jods/html");
    expect(result.rules.join(" ")).toContain("key=${id}");
  });

  it("uses only the store for state without a page", () => {
    expect(recommendJodsPattern({ role: "state-only" }).helper).toBe("jods");
  });

  it("infers form role from a snippet", () => {
    const result = recommendJodsPattern({
      snippet: "return <input value={name} />",
    });
    expect(result.role).toBe("form");
    expect(result.helper).toBe("jods/html");
  });
});
