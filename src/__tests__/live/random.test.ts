/**
 * Random programs: several people change the same things, go offline, take back what they did, and the server ends in
 * between. In the end all have the same, nothing is lost, and undo has taken back only what was done there.
 * Two seconds for each kind, and at least 20 programs. For longer: `bash experiments/seven/random/all.sh 300`.
 */
import { execFile, execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

const dir = resolve(process.cwd(), "experiments/seven/random");
const env = { ...process.env, LEAST: "20" }; // so many programs, also when this machine is busy
const run = async (script: string, kind: string) => String((await promisify(execFile)("node", [script, "2", kind], { cwd: dir, env, maxBuffer: 1e8 })).stdout);
beforeAll(() => void execFileSync("node", ["bundle.mjs"], { cwd: dir }));

describe.concurrent("random programs", () => {
  it.each([
    ["network.mjs", "calm"],
    ["network.mjs", "clocks"],
    ["network.mjs", "refuse"],
    ["network.mjs", "storm"],
    ["shared-undo.mjs", "one"],
    ["shared-undo.mjs", "own"],
    ["shared-undo.mjs", "same"],
    ["shared-undo.mjs", "mark"],
  ])("%s %s", async (script, kind) => {
    const said = await run(script, kind);
    expect(+said.match(/(\d+) programs/)![1]).toBeGreaterThanOrEqual(20);
    expect(said).toContain("wrong: {}");
  }, 60_000);
});
