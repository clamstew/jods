import { describe, expect, it } from "vitest";
import * as core from "../../experimental/core";
import { runFuzz, type CoreApi, type FuzzStats } from "./fuzz-model";

const api = core as unknown as CoreApi;
const SEEDS = +(process.env.FUZZ_SEEDS || 120);

function run(mode: "sync" | "auto", computeds: boolean, from: number): FuzzStats {
  const total: FuzzStats = {
    steps: 0, writes: 0, effectiveWrites: 0, effectRuns: 0, effectChecks: 0, deepCalls: 0,
    snapshots: 0, sharedIdentityChecks: 0, computedReads: 0, thrown: 0, objects: 0,
  };
  for (let seed = from; seed < from + SEEDS; seed++) {
    const s = runFuzz(api, { seed, mode, computeds });
    for (const k of Object.keys(total) as (keyof FuzzStats)[]) total[k] += s[k];
  }
  return total;
}

describe("experimental core against a naive model", () => {
  it("synchronous delivery", () => {
    const s = run("sync", true, 1);
    // The run must really exercise each kind of check.
    expect(s.effectRuns).toBeGreaterThan(SEEDS * 20);
    expect(s.deepCalls).toBeGreaterThan(SEEDS * 5);
    expect(s.sharedIdentityChecks).toBeGreaterThan(SEEDS * 20);
    expect(s.computedReads).toBeGreaterThan(SEEDS * 5);
    expect(s.thrown).toBeGreaterThan(0);
  });

  it("delivery through flushSync (auto batch)", () => {
    const s = run("auto", true, 10_001);
    expect(s.effectRuns).toBeGreaterThan(SEEDS * 20);
  });

  it("without computeds, nothing is left on any object at the end", () => {
    const s = run("sync", false, 20_001);
    expect(s.effectRuns).toBeGreaterThan(SEEDS * 20);
  });
});
