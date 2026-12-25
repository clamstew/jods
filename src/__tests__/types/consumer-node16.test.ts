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

    // One file for each entry: `jods` needs no other file, `jods/history` only `jods`.
    const read = (name: string) => readFileSync(resolve(root, "dist", name), "utf8");
    expect(read("index.d.ts")).not.toContain('from "./');
    expect(read("history.d.ts")).toContain('from "./index.js"');
    expect(read("history.d.cts")).toContain('from "./index.cjs"');

    // What someone reads who builds an app: all of it fits in one look.
    const main = ["index", "element", "html", "persist-local", "history", "batch"];
    expect(main.map((name) => read(`${name}.d.ts`)).join("").length).toBeLessThan(16_500);

    const result = spawnSync("node", ["scripts/check-consumer-types.mjs"], {
      cwd: root,
      encoding: "utf8",
    });
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });
});
