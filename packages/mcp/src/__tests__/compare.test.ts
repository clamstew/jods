import { describe, expect, it } from "vitest";
import { compareMigrationSize } from "../compare.js";

describe("compare_migration_size", () => {
  it("returns gzip bytes, loc, deltas, and jods subpath sizes", () => {
    const result = compareMigrationSize({
      beforeCode: "const x = 1;\nconst y = 2;\n",
      afterCode: "import { store } from 'jods';\nconst s = store({ x: 1 });\n",
      jodsSubpaths: ["jods"],
    });
    expect(result.before.bytes).toBeGreaterThan(0);
    expect(result.after.loc).toBe(2);
    expect(result.delta.loc).toBe(0);
    expect(result.jods.totalBytes).toBeGreaterThan(0);
    expect(result.jods.entries[0]?.formatted).toMatch(/kB|B/);
    expect(result.jods.sizeLimit.entries.jods).toEqual(
      expect.objectContaining({
        storeBytes: 4584,
        fullMainBytes: 6471,
      })
    );
    expect(result.baseline).toBeNull();
  });

  it("uses sourced versioned production baselines in a realistic size range", () => {
    const cases = [
      { id: "react-zustand" as const, min: 40000, max: 120000 },
      { id: "react-redux-toolkit" as const, min: 40000, max: 140000 },
      { id: "lit" as const, min: 4000, max: 12000 },
      { id: "preact-signals" as const, min: 4000, max: 16000 },
    ];

    for (const item of cases) {
      const result = compareMigrationSize({
        beforeCode: "a",
        afterCode: "b",
        jodsSubpaths: ["jods"],
        baseline: item.id,
      });
      expect(result.baseline?.id).toBe(item.id);
      expect(result.baseline?.source).toBe("versioned-reference-table");
      expect(result.baseline?.bytes).toBeGreaterThanOrEqual(item.min);
      expect(result.baseline?.bytes).toBeLessThanOrEqual(item.max);
      expect(result.baseline?.bytes).toBeGreaterThan(1000);
      expect(result.baseline).toEqual(
        expect.objectContaining({
          version: expect.stringMatching(/@\d/),
          note: expect.stringMatching(/reference baseline/i),
        })
      );
    }

    const react = compareMigrationSize({
      beforeCode: "a",
      afterCode: "b",
      jodsSubpaths: ["jods"],
      baseline: "react-zustand",
    });
    expect(react.baseline?.bytes).toBeGreaterThan(10000);
    expect(react.baseline?.formatted).toMatch(/kB/);
  });
});
