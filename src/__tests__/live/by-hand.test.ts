/**
 * What people see of `jods/live`, case by case. The cases stand in `experiments/seven/random/{by-hand,connection}.mjs`,
 * so that they can also run alone, without a test runner. Each line that they print is a test here.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dir = resolve(process.cwd(), "experiments/seven/random");
execFileSync("node", ["bundle.mjs"], { cwd: dir });

for (const [script, least] of [["by-hand.mjs", 24], ["connection.mjs", 100]] as const) {
  const lines = spawnSync("node", [script], { cwd: dir, encoding: "utf8", maxBuffer: 1e8 }).stdout.split(/\n(?=ok |WRONG )/);
  describe(script, () => {
    it("ran to its end", () => expect(lines.length).toBeGreaterThan(least));
    for (const line of lines) it(line.split("\n")[0].replace(/^(ok|WRONG)\s+/, ""), () => void expect(line).toMatch(/^ok /));
  });
}
