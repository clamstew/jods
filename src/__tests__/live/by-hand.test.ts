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

it("keeps the later write when the reconnect clock does not move", () => {
  const lines = spawnSync("node", ["--input-type=module", "-e", 'Date.now = () => 1800000000000; await import("./connection.mjs");'], { cwd: dir, encoding: "utf8", maxBuffer: 1e8 }).stdout.split(/\n(?=ok |WRONG )/);
  const line = lines.find((text) => text.includes("then it is there again: everybody has the same, also what was written into it meanwhile"));
  expect(line).toMatch(/^ok /);
});
