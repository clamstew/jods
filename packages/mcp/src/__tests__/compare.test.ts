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
    expect(result.baseline).toBeNull();
  });

  it("uses local node_modules or a labeled reference table for baselines", () => {
    const zustand = compareMigrationSize({
      beforeCode: "a",
      afterCode: "b",
      jodsSubpaths: ["jods"],
      baseline: "react-zustand",
    });
    expect(zustand.baseline?.id).toBe("react-zustand");
    expect(["local-node_modules", "versioned-reference-table"]).toContain(
      zustand.baseline?.source
    );

    const lit = compareMigrationSize({
      beforeCode: "a",
      afterCode: "b",
      jodsSubpaths: ["jods/element"],
      baseline: "lit",
    });
    expect(lit.baseline?.source).toBe("versioned-reference-table");
    expect(lit.baseline).toEqual(
      expect.objectContaining({
        note: expect.stringMatching(/reference table/i),
      })
    );
  });
});
