import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { diff as diffFromSource } from "../../diff";
import { store } from "../../core/store";
import * as main from "../../index";
import * as diffEntry from "../../diff";

const distDir = resolve(__dirname, "../../../dist");
const distIndexJs = resolve(distDir, "index.js");
const distIndexCjs = resolve(distDir, "index.cjs");
const distDiffJs = resolve(distDir, "diff.js");
const distDiffCjs = resolve(distDir, "diff.cjs");
const distReady =
  existsSync(distIndexJs) &&
  existsSync(distIndexCjs) &&
  existsSync(distDiffJs) &&
  existsSync(distDiffCjs);

const before = { name: "Pip", age: 30, tags: ["a"] };
const after = { name: "Pip", age: 31, tags: ["a", "b"] };
const expected = {
  age: { __old: 30, __new: 31 },
  tags: { "1": { __added: "b" } },
};

describe("jods/diff", () => {
  it("exports diff from the source entry, and jods still exports it too", () => {
    expect(Object.keys(diffEntry).sort()).toEqual(["diff"]);
    expect(Object.keys(main)).toContain("diff");
    expect(diffEntry.diff).toBe(diffFromSource);
    expect(main.diff).toBe(diffFromSource);
  });

  it("returns the same result as the main jods export", () => {
    expect(diffFromSource(before, after)).toEqual(expected);
    expect(main.diff(before, after)).toEqual(diffFromSource(before, after));

    const left = store({ count: 0, name: "a" });
    const right = store({ count: 1, name: "a" });
    expect(diffEntry.diff(left, right)).toEqual({
      count: { __old: 0, __new: 1 },
    });
  });

  it.skipIf(!distReady)(
    "built ESM jods/diff matches built jods, and stays a standalone entry",
    async () => {
      const fromDiff = await import(pathToFileURL(distDiffJs).href);
      const fromMain = await import(pathToFileURL(distIndexJs).href);

      expect(Object.keys(fromDiff).sort()).toEqual(["diff"]);
      expect(fromMain.diff(before, after)).toEqual(expected);
      expect(fromDiff.diff(before, after)).toEqual(fromMain.diff(before, after));
      expect(fromDiff.diff({ a: 1 }, { a: 1 })).toBeUndefined();
      expect("store" in fromDiff).toBe(false);
    }
  );

  it.skipIf(!distReady)(
    "built CJS jods/diff matches built jods",
    () => {
      const reqDiff = createRequire(pathToFileURL(distDiffCjs).href);
      const reqMain = createRequire(pathToFileURL(distIndexCjs).href);
      const fromDiff = reqDiff(distDiffCjs) as { diff: typeof diffFromSource };
      const fromMain = reqMain(distIndexCjs) as { diff: typeof diffFromSource };

      expect(Object.keys(fromDiff).sort()).toEqual(["diff"]);
      expect(fromDiff.diff(before, after)).toEqual(expected);
      expect(fromDiff.diff(before, after)).toEqual(fromMain.diff(before, after));
    }
  );

  it.skipIf(!distReady)(
    "loads as a standalone ESM entry, without importing jods",
    () => {
      const result = spawnSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `import { diff } from ${JSON.stringify(pathToFileURL(distDiffJs).href)};
           const out = diff({ n: 1 }, { n: 2 });
           if (JSON.stringify(out) !== JSON.stringify({ n: { __old: 1, __new: 2 } })) {
             console.error(out);
             process.exit(1);
           }`,
        ],
        { encoding: "utf8" }
      );
      expect(result.status, result.stderr).toBe(0);
    }
  );
});
