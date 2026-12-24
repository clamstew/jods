import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getJodsExample } from "../examples.js";

const jodsVersion = (
  JSON.parse(readFileSync(resolve(process.cwd(), "../../package.json"), "utf8")) as {
    version: string;
  }
).version;

describe("get_jods_example", () => {
  it("returns the h example with auto-tracking notes", () => {
    const example = getJodsExample({ topic: "h" });
    // The examples may be ahead of an unreleased package, never a major version behind.
    expect(parseInt(example.version)).toBeGreaterThanOrEqual(parseInt(jodsVersion));
    expect(example.subpath).toBe("jods/h");
    expect(example.code).toContain('from "jods/h"');
    expect(example.code).toContain('XCounter.define("x-counter")');
    expect(example.notes.join(" ")).toMatch(/auto-tracks/);
    expect(example.precedence[0]).toMatch(/jods\/html/);
  });

  it("returns html form guidance and props guidance", () => {
    const html = getJodsExample({ subpath: "jods/html" });
    expect(html.code).toContain("html`");
    expect(html.notes.join(" ")).toMatch(/focus/);

    const props = getJodsExample({ topic: "props" });
    expect(props.notes.join(" ")).toMatch(/read-only/);
    expect(props.code).toContain("this.items = [...this.items, item]");
  });

  it("places ClassName.define after the class body in the element example", () => {
    const example = getJodsExample({ topic: "element" });
    const propsAt = example.code.indexOf("static props");
    const shadowAt = example.code.indexOf("static shadow");
    const classEndAt = example.code.indexOf("}\nCounterSummary.define");
    const defineAt = example.code.indexOf('CounterSummary.define("counter-summary")');
    expect(propsAt).toBeGreaterThan(-1);
    expect(shadowAt).toBeGreaterThan(-1);
    expect(classEndAt).toBeGreaterThan(propsAt);
    expect(classEndAt).toBeGreaterThan(shadowAt);
    expect(defineAt).toBeGreaterThan(classEndAt);
    expect(example.code).not.toMatch(/\bstore\s*=/);
    expect(example.code).not.toContain("static { this.define");
    expect(example.notes.join(" ")).toMatch(/static hydrate = true/);
  });

  it("returns a hydrate example with jods/html and ClassName.define after the class body", () => {
    const example = getJodsExample({ topic: "hydrate" });
    expect(example.subpath).toBe("jods/element");
    expect(example.code).toContain("static hydrate = true");
    expect(example.code).toContain("static shadow = true");
    expect(example.code).toContain('from "jods/html"');
    expect(example.code).toContain("html`");
    expect(example.code).toContain("return html");
    expect(example.code).not.toContain("build(");
    expect(example.code).not.toContain('from "jods/h"');
    expect(example.code).toContain('CounterEl.define("counter-el")');
    expect(example.code).not.toContain("static { this.define");
    expect(example.notes.join(" ")).toMatch(/Declarative Shadow DOM/);
    expect(example.precedence[0]).toMatch(/jods\/html/);
  });

  it("returns a reactive history example with canBack, canForward, and currentIndex", () => {
    const example = getJodsExample({ topic: "history" });
    expect(example.subpath).toBe("jods/history");
    expect(example.code).toContain("counterHistory.canBack");
    expect(example.code).toContain("counterHistory.canForward");
    expect(example.code).toContain("counterHistory.currentIndex");
    expect(example.code).toContain('from "jods/html"');
    expect(example.code).toContain('HistoryBar.define("history-bar")');
    expect(example.code).toContain("return html`");
    expect(example.code).not.toContain("replaceChildren");
    expect(example.code).not.toContain("static { this.define");
    expect(example.notes.join(" ")).toMatch(/reactive/);
    expect(example.precedence[0]).toMatch(/jods\/html/);
  });

  it("rejects unknown topics", () => {
    expect(() => getJodsExample({ topic: "unknown-topic" })).toThrow(/Unknown topic/);
  });

  it("rejects prototype keys with the unknown-topic error", () => {
    for (const topic of ["__proto__", "constructor", "toString"]) {
      expect(() => getJodsExample({ topic })).toThrow(/Unknown topic/);
    }
  });
});
