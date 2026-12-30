/**
 * Random programs: up to four tabs change the same store, in a storage that works as in Chrome, where a text can replace
 * another one that nobody has seen yet. In the end all show the same, nothing is lost, and undo has taken back only what was
 * done there. Two seconds for each kind. For longer: `PAUSE=100 STAY=1 node experiments/seven/random/tabs.mjs 60`.
 */
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const dir = resolve(process.cwd(), "experiments/seven/random");
it.each([
  ["nothing is lost", { STAY: "1" }],
  ["undo takes back only what was done there", { UNDO: "1", KEEP: "1" }],
])("%s", (_, env) => {
  const said = String(execFileSync("node", ["tabs.mjs", "2"], { cwd: dir, env: { ...process.env, PAUSE: "100", ...env } }));
  expect(+said.match(/(\d+) programs/)![1]).toBeGreaterThan(50);
  expect(said).toContain(" 0 wrong");
}, 60_000);
