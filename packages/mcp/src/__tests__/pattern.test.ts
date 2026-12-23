import { describe, expect, it } from "vitest";
import { recommendJodsPattern } from "../pattern.js";

describe("recommend_jods_pattern", () => {
  it("defaults web components to jods/h", () => {
    const result = recommendJodsPattern({ environment: "web-components" });
    expect(result.helper).toBe("jods/h");
    expect(result.imports.some((line) => line.includes("jods/h"))).toBe(true);
    expect(result.bundle.totalBytes).toBeGreaterThan(0);
    expect(result.autoTracking).toMatch(/auto-tracks/);
    expect(result.efficiency.join(" ")).toMatch(/batch\(\) only when/);
  });

  it("picks html for forms and element for canvas", () => {
    expect(recommendJodsPattern({ role: "form" }).helper).toBe("jods/html");
    expect(recommendJodsPattern({ role: "modal" }).helper).toBe("jods/html");
    expect(recommendJodsPattern({ role: "canvas" }).helper).toBe("jods/element");
    expect(recommendJodsPattern({ role: "leaf" }).helper).toBe("jods/element");
  });

  it("pairs list roles with jods/list", () => {
    const result = recommendJodsPattern({ role: "list" });
    expect(result.helper).toBe("jods/h");
    expect(result.imports.some((line) => line.includes("jods/list"))).toBe(true);
  });

  it("uses core jods for node and state-only roles", () => {
    expect(recommendJodsPattern({ environment: "node" }).helper).toBe("jods");
    expect(recommendJodsPattern({ role: "state-only" }).helper).toBe("jods");
  });

  it("infers form role from a snippet", () => {
    const result = recommendJodsPattern({
      snippet: "return <input value={name} />",
      environment: "web-components",
    });
    expect(result.role).toBe("form");
    expect(result.helper).toBe("jods/html");
  });
});
