/**
 * Published declaration files must type-check for consumers using
 * TypeScript moduleResolution node16 / nodenext (ESM and CJS).
 *
 * Requires `pnpm build` so dist/ contains rewritten .d.ts / .d.cts files.
 */
import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../../..");

describe("published types under node16/nodenext", () => {
  it("rewrites dist declaration imports and type-checks every public subpath", () => {
    expect(
      existsSync(resolve(root, "dist/index.d.ts")),
      "run pnpm build first so dist declarations exist"
    ).toBe(true);

    const indexDts = readFileSync(resolve(root, "dist/index.d.ts"), "utf8");
    expect(indexDts).toContain('from "./core/index.js"');
    expect(indexDts).toContain('from "./life-cycle/on-update.js"');
    expect(indexDts).toContain('from "./computed');
    expect(indexDts).toContain('from "./json');
    expect(indexDts).toContain('from "./diff');
    expect(indexDts).not.toMatch(/from "\.\/core"/);

    const result = spawnSync("node", ["scripts/check-consumer-types.mjs"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });
});
