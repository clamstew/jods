import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SUBPATHS } from "../constants.js";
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
      "@click=${todosHistory.undo}",
      "todos.items.push(",
      "key=${",
      "no preventDefault()",
    ]) {
      expect(text).toContain(point);
    }
  });

  it("shows the short forms in its first answer, with the traps", () => {
    const { notes } = getJodsExample();
    const text = notes.join("\n");
    for (const point of ["${badge(user)}", "${user.note && html`...`}", "count > 0 && ...", "FormData"]) {
      expect(text).toContain(point);
    }
    for (const [, topic] of text.matchAll(/\(topic (\w+)\)/g)) expect(EXAMPLE_TOPICS).toContain(topic);
  });

  it.each(["app", "persist"] as const)("says in %s how an app hears that nothing can be saved", (topic) => {
    const { code, notes } = getJodsExample({ topic });
    expect(`${code}\n${notes.join("\n")}`).toContain("!device.open && html`");
  });

  it("makes the page for agents from the first answer", () => {
    const page = agentPage();
    expect(page).toContain(getJodsExample().code);
    // The package it ships in has the new names, and types for `e`. No number to keep up to date.
    expect(page).not.toMatch(/\.back\(|\.forward\(|canBack|canForward|e: any|jods@?\s?\d/);
    for (const subpath of SUBPATHS) expect(page).toContain(subpath);
    // Every session pays for it: about 1,000 tokens.
    expect(page.length).toBeLessThan(4450);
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

  it("gives for the entries of jods 6 what does the same now", () => {
    for (const old of ["jods/persist", "jods/persist/local", "jods/persist/session", "jods/persist/indexeddb"])
      expect(getJodsExample({ topic: old }).topic).toBe("persist");
    for (const old of ["jods/sync", "sync"]) expect(getJodsExample({ topic: old }).topic).toBe("live");
    expect(getJodsExample({ topic: "jods/sync/protect" }).topic).toBe("live-server");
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

  it("says what is easy to get wrong in props, history, persist, html and onUpdate", () => {
    const notes = (topic: string) => getJodsExample({ topic }).notes.join("\n");
    expect(notes("props")).toContain("this.items.push(x) changes it in the store");
    expect(notes("history")).toContain("Typed text is one step");
    expect(notes("html")).toContain("aria-expanded=${open}");
    expect(notes("subscribe")).toContain("once at the start");
    expect(notes("edit")).toContain("typed text stays with its item");
    expect(notes("persist")).toContain("From the first change on, the whole store is saved");
    expect(notes("live")).toContain("nobody else can make");
  });

  it("points hydrate at the opt-in jods/html/hydrate entry", () => {
    const { code, notes, subpath } = getJodsExample({ topic: "hydrate" });
    expect(subpath).toBe("jods/html/hydrate");
    expect(code).toContain('from "jods/html/hydrate"');
    expect(getJodsExample({ topic: "jods/html/hydrate" }).code).toBe(code);
    expect(notes.join("\n")).toMatch(/jods\/html\/hydrate/);
    expect(notes.join("\n")).not.toMatch(/focus is lost/);
  });
});
