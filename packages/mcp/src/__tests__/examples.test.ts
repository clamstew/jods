import { describe, expect, it } from "vitest";
import { SUBPATHS } from "../constants.js";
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
      "todosHistory.back()",
      "todos.items.push(",
      "key=${",
      "no preventDefault()",
    ]) {
      expect(text).toContain(point);
    }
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
