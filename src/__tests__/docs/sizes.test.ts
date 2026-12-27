import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pages } from "../../../scripts/sizes/pages.mjs";
import { formatSize, writePlaces } from "../../../scripts/sizes/text.mjs";

const page = `
## One {#one}

| Entry | Size | Limit |
| --- | ---: | ---: |
| \`jods/h\` | **+398 B** | 500 B |
| \`jods/html\` | 3.12 kB | 3.2 kB |

## Two {#two}

| \`jods/h\` | 1.00 kB |

Measured 2025-01-02 with jods 4.0.0: 5 kB.
`;

describe("sizes in the Markdown pages", () => {
  it("writes sizes for each language", () => {
    expect(formatSize(4953)).toBe("4.95 kB");
    expect(formatSize(9495)).toBe("9.50 kB");
    expect(formatSize(554)).toBe("554 B");
    expect(formatSize(4953, "es")).toBe("4,95 kB");
    expect(formatSize(4953, "fr")).toBe("4,95 ko");
    expect(formatSize(554, "fr")).toBe("554 o");
    expect(formatSize("1.8 kB", "fr")).toBe("1,8 ko");
  });

  it("changes only the first sizes of the named row, in the named section", () => {
    const written = writePlaces(page, [{ row: "`jods/h`", section: "one", values: ["1,23 ko"] }]);
    expect(written).toBe(page.replace("398 B", "1,23 ko"));
    // The new text is found again, so a second run works.
    expect(writePlaces(written, [{ row: "`jods/h`", section: "one", values: ["398 B"] }])).toBe(page);
  });

  it("fills the slots of a sentence", () => {
    const text = "Measured {date} with jods {version}: {size}.";
    expect(writePlaces(page, [{ text, values: ["2026-01-02", "5.0.0", "6 kB"] }])).toContain(
      "Measured 2026-01-02 with jods 5.0.0: 6 kB."
    );
  });

  it.each([
    [{ row: "`jods/gone`", values: ["1 B"] }, /"`jods\/gone`" is there 0 times/],
    [{ row: "`jods/h`", values: ["1 B"] }, /is there 2 times/],
    [{ row: "`jods/h`", section: "gone", values: ["1 B"] }, /no heading with \{#gone\}/],
    [{ row: "`jods/h`", section: "two", values: ["1 B", "2 B"] }, /has 1 sizes, not 2/],
    [{ text: "Weighs {size}.", values: ["1 B"] }, /is there 0 times/],
  ])("fails when a place is not there: %o", (place, message) => {
    expect(() => writePlaces(page, [place])).toThrow(message);
  });

  it("finds every place in the real pages", () => {
    const sizes = JSON.parse(readFileSync("bench/sizes.json", "utf8"));
    for (const { path, places } of pages({ sizes, limits: {} })) {
      let text = readFileSync(path, "utf8");
      for (const place of places) {
        try {
          text = writePlaces(text, [place]);
        } catch (error: unknown) {
          // Measured entries can land before their Markdown table rows do
          // (for example jods/persist/filter on next). Missing rows are skipped
          // by scripts/sizes/write.mjs the same way; other mismatches still fail.
          const message = error instanceof Error ? error.message : String(error);
          if (!/ is there 0 times, not once$/.test(message)) {
            expect.fail(`${path}: ${message}`);
          }
        }
      }
    }
  });
});
