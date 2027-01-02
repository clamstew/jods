// History reproductions for TLC counterexamples of tla/HistoryCore.tla against
// clamstew/jods claude/seven @ c870fd0d60dd7eb44608b08bc0d652a8fa6973e0 (jods@7.0.0, dist/history.js).
// Ported to the 7.0 API: store.getState() was removed in 7.0 (aada4959f); plain data snapshots use
// cloneData(s) with Object.getOwnPropertyDescriptor(s, k) and computed checks use isComputed().
// HistoryCore.tla models 6.0/6.1/7.0 change-based Step[] undo (modes v610, v600, pr650a).
// Each case prints REPRODUCED / NOT_REPRO / ERROR plus the observed values.
// Exits nonzero if any case throws or if the reproduced set differs from EXPECTED_REPRODUCED.
import { JODS_INDEX_URL, JODS_HISTORY_URL, JODS_BATCH_URL, resultsFile } from "./paths.mjs";
const { store, computed, isComputed: isComputedVal, json } = await import(JODS_INDEX_URL());
const { history } = await import(JODS_HISTORY_URL());
const { batch } = await import(JODS_BATCH_URL());
import { writeFileSync } from "node:fs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COMMIT = "c870fd0d60dd7eb44608b08bc0d652a8fa6973e0";
const EXPECTED_REPRODUCED = new Set(["HIST-2", "HIST-6"]);

const rawProp = (s, k) => Object.getOwnPropertyDescriptor(s, k)?.value;

const cloneData = (s) => {
  const snap = json(s);
  const out = {};
  for (const k of Object.keys(snap)) {
    if (typeof rawProp(s, k) === "function") continue;
    out[k] = structuredClone(snap[k]);
  }
  return out;
};

// Reconstruct all states 0..h.length via travelTo() and restore currentIndex.
const snapshotStates = (s, h) => {
  const cur = h.currentIndex;
  const len = h.length;
  if (len === 0) return [cloneData(s)];
  const states = [];
  for (let i = 0; i <= len; i++) {
    h.travelTo(i);
    states.push(cloneData(s));
  }
  h.travelTo(cur);
  return states;
};

const E = (s, h) => JSON.stringify(snapshotStates(s, h)) + "@" + h.currentIndex;
const isComputed = (s, k = "dbl") => isComputedVal(rawProp(s, k));
const D = (s, k = "dbl") => {
  const raw = rawProp(s, k);
  if (isComputedVal(raw)) {
    const v = s[k];
    return `computed(${s.count ? "x" + v / s.count : "?"})=${v}`;
  }
  return `plain=${String(raw)}`;
};
const mult = (s) => (isComputed(s) && s.count ? s.dbl / s.count : null);

const results = [];
async function test(id, name, source, fn) {
  try {
    const out = await fn();
    results.push({ id, name, source, ...out });
    console.log(`[${out.reproduced ? "REPRODUCED" : "NOT_REPRO"}] ${id}: ${name}`);
    console.log("   ", out.detail);
  } catch (err) {
    results.push({ id, name, source, status: "ERROR", error: String((err && err.stack) || err) });
    console.log(`[ERROR] ${id}: ${name} -> ${err}`);
  }
}

// HIST-1: StateMatchesCurrentEntry / RecordingConsistent (main)
await test("HIST-1", "[Fixed in PR #206 / jods@3.1.1] Write synchronously after undo()/travelTo() is silently not recorded", "HistoryCore.StateMatchesCurrentEntry; src/history/core.ts:141-177 (going counter cleared synchronously in finally)", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.count = 1; h.flush();
  s.count = 2; h.flush();
  h.undo();                 // idx 1, count 1
  s.count = 5;              // synchronous write right after undo()
  const immediate = E(s, h);
  await sleep(25);
  const after = E(s, h);
  const countAfter = s.count;
  s.count = 6; h.flush();
  const next = E(s, h);
  const finalStates = snapshotStates(s, h);
  return {
    reproduced: finalStates.every((st) => st.count !== 5),
    detail: `states [0,1,2]@2; undo -> @1; sync s.count=5 -> ${immediate}; after 25ms -> ${after} (count=${countAfter}); s.count=6 -> ${next}. Recorded count=5: ${finalStates.some((st) => st.count === 5)}.`
  };
});

// HIST-2: undo to before computed was defined leaves computed on store (intentional stays() design in jods@6.0.0+)
await test("HIST-2", "undo() to an entry before a computed was defined leaves that computed on the store (intentional stays() design in jods@6.0.0)", "HistoryCore.ComputedMatchesHistoryPosition; src/history/core.ts:13,158", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.count = 1; h.flush();                        // idx 1
  s.dbl = computed(() => s.count * 2); h.flush(); // defined at idx 1 (stays() -> no step)
  await sleep(20);
  h.undo();                                      // idx 0: dbl did not exist yet
  await sleep(20);
  return {
    reproduced: isComputed(s),
    detail: `dbl defined at index 1; after undo() to index 0: ${D(s)}, idx=${h.currentIndex} (expected plain/absent under 5.x HistoryCore; kept by stays() in 6.0+)`
  };
});

// HIST-3: deleted computed resurrected by travel across delete s.dbl (REGRESSED in jods@6.0.0 / PR #639; fixed in PR #650)
await test("HIST-3", "[Fixed in PR #650 / jods@6.1.0; regressed in PR #639 / jods@6.0.0, issue #649] travelTo() across delete s.dbl resurrects the deleted computed (stays() keeps computed on redo)", "HistoryCore.DeletedComputedNotResurrected; src/history/core.ts:6,13,20,101,158", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2); h.flush();
  s.count = 1; h.flush();
  delete s.dbl; h.flush();
  s.count = 2; h.flush();
  await sleep(20);
  const before = D(s);
  const top = h.length;
  h.travelTo(1);
  await sleep(20);
  h.travelTo(top);
  await sleep(20);
  const repro = isComputed(s);
  const afterD = D(s);
  return {
    reproduced: repro,
    detail: `before travel: ${before}; travelTo(1) then travelTo(${top}) -> ${afterD} at ${E(s, h)} (expected deleted)`
  };
});

// HIST-3b: inverse of #649 (PR #650 first attempt 715b4427 overcorrection):
// a computed or method added after undo() must survive redo() / forward travelTo().
await test("HIST-3b", "Computed or method added after undo() is dropped on redo() (inverse of #649; catches pr650a overcorrection)", "HistoryCore.AddedFunctionSurvivesTravel; src/history/core.ts:6,13,20,101,158", async () => {
  const s = store({ count: 1 });
  const h = history(s);
  s.count = 2; h.flush();
  h.undo();
  await sleep(20);
  s.dbl = computed(() => s.count * 2);
  s.inc = () => s.count++;
  h.flush();
  await sleep(20);
  h.redo();
  await sleep(20);
  const computedSurvived = isComputed(s);
  const methodSurvived = typeof rawProp(s, "inc") === "function";
  return {
    reproduced: !computedSurvived || !methodSurvived,
    detail: `after undo -> add computed & method -> redo: dbl=${D(s)} (survived=${computedSurvived}), inc=${typeof rawProp(s, "inc")} (survived=${methodSurvived}), count=${s.count}`
  };
});

// HIST-4: redefinition at the same index restores the earlier definition
await test("HIST-4", "[Fixed in PR #530 / jods@5.0.0] Two computed definitions assigned at the same history index: travel restores the earlier one", "src/history/core.ts:13,148-166", async () => {
  const s = store({ count: 1 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);
  s.dbl = computed(() => s.count * 3);
  h.flush();
  s.count = 2; h.flush();
  await sleep(20);
  h.undo();
  await sleep(20);
  return {
    reproduced: mult(s) === 2,
    detail: `at idx 0 dbl redefined x2 then x3; after undo(): ${D(s)} (expected x3)`
  };
});

// HIST-5: clear() leaves registry index stale
await test("HIST-5", "[Fixed in PR #530 / jods@5.0.0] After clear(), a redefined computed is stamped with the stale pre-clear registry index; undo() restores the old definition", "src/history/core.ts:184-189 (clear resets steps and at)", async () => {
  const s = store({ count: 1 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2); h.flush();
  s.count = 2; h.flush();
  s.count = 3; h.flush();
  h.clear();
  s.dbl = computed(() => s.count * 3); h.flush();
  await sleep(20);
  s.count = 4; h.flush();
  h.undo();
  await sleep(20);
  return {
    reproduced: mult(s) === 2,
    detail: `clear at idx 2, redefined dbl x3, write, undo to cleared base: ${D(s)} at ${E(s, h)} (expected x3)`
  };
});

// HIST-6: maxEntries trimming keeps computed on older entry (intentional stays() design in jods@6.0.0+)
await test("HIST-6", "After maxEntries trimming, a computed defined at the newest entry survives travelTo() an older entry (intentional stays() design in jods@6.0.0)", "HistoryCore.ComputedMatchesHistoryPosition; src/history/core.ts:13,121,158", async () => {
  const s = store({ count: 0 });
  const h = history(s, { maxEntries: 3 });
  s.count = 1; h.flush();
  s.count = 2; h.flush();
  s.count = 3; h.flush();
  s.count = 4; h.flush();                  // trims oldest step; length === 3
  const trimmed = E(s, h);
  s.dbl = computed(() => s.count * 2); h.flush();
  await sleep(20);
  h.travelTo(1);
  await sleep(20);
  const at1 = D(s);
  return {
    reproduced: isComputed(s),
    detail: `after trim ${trimmed}; dbl defined at head; travelTo(1) -> ${at1} (expected absent under 5.x HistoryCore; kept by stays() in 6.0+)`
  };
});

// HIST-7: truncated future branch definitions survive
await test("HIST-7", "[Fixed in PR #530 / jods@5.0.0] Computed defined on a future branch that is truncated by a new write is still restored on the new branch", "src/history/core.ts:118-121 (steps.length = at truncates future branch)", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.count = 1; h.flush();
  s.count = 2; h.flush();
  s.dbl = computed(() => s.count * 4); h.flush();
  await sleep(20);
  h.undo(); await sleep(20);
  delete s.dbl; h.flush();
  s.count = 5; h.flush();
  await sleep(20);
  h.undo(); await sleep(20);
  return {
    reproduced: isComputed(s),
    detail: `new branch deleted dbl; after undo(): ${D(s)} at ${E(s, h)} (expected deleted)`
  };
});

// HIST-8: options.throttleMs > 0 coalesces rapid writes across turns within throttleMs
await test("HIST-8", "[Fixed in PR #116 / jods@2.4.0] options.throttleMs > 0 does not coalesce writes; every write creates an entry", "src/history/core.ts:111-112 (throttleMs merges writes within window via join(last))", async () => {
  const s = store({ count: 0 });
  const h = history(s, { throttleMs: 40 });
  s.count = 1; await sleep(0);
  s.count = 2; await sleep(0);
  s.count = 3; await sleep(0);
  const duringWindow = h.length;
  await sleep(70);
  const afterWindow = h.length;
  const states = snapshotStates(s, h);
  const finalState = E(s, h);
  const coalescedCount = states[1]?.count;
  h.destroy();
  return {
    reproduced: duringWindow !== 1 || afterWindow !== 1 || coalescedCount !== 3,
    classification: "fixed on main in PR #116 / jods@2.4.0 (7a25a6c0); 6.0+ uses join(last) coalescing",
    detail: `throttleMs=40, three turns within window: during window steps=${duringWindow}, after window ${finalState} (expected 1 coalesced step with count=3)`
  };
});

// HIST-9: computed assigned inside a batch is tracked and restored when replaced
await test("HIST-9", "[Fixed in PR #530 / jods@5.0.0] Computed assigned inside batch(fn) is not registered for history; replacing it and travelling back does not restore it", "src/history/core.ts:13,148-166", async () => {
  const s = store({ count: 1 });
  const h = history(s);
  batch(() => { s.dbl = computed(() => s.count * 3); });
  h.flush();
  const assigned = D(s);
  s.count = 2; h.flush();
  await sleep(20);
  s.dbl = computed(() => s.count * 5); h.flush();
  await sleep(20);
  s.count = 3; h.flush();
  await sleep(20);
  let plainOverwrite;
  try {
    s.dbl = 7;
    plainOverwrite = "succeeded";
  } catch (err) {
    plainOverwrite = "threw (" + err.message + ")";
  }
  await sleep(20);
  h.travelTo(0);
  await sleep(20);
  const restored = isComputed(s) && mult(s) === 3;
  return {
    reproduced: !restored,
    status: restored ? "FIXED: batch-assigned computed is tracked and restored" : "REPRODUCED",
    detail: "batch-assigned " + assigned + "; replaced with computed x5; plain overwrite " + plainOverwrite + "; travelTo(0) -> " + D(s) + " at " + E(s, h) + " (expected computed x3)"
  };
});

// HIST-10: nested writes, nested deletes and array mutations are recorded as history steps
await test("HIST-10", "[Fixed in PR #198 / jods@3.1.0] Nested writes, nested deletes and array mutations are not recorded as history entries", "src/history/core.ts:94-136 (note hook records every mutated Node)", async () => {
  const obs = {};
  const stepsOf = {};
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    s.o.x = 1;
    await sleep(20);
    stepsOf.nestedWrite = h.length;
    obs.nestedWrite = E(s, h);
    obs.nestedWriteLive = JSON.stringify(cloneData(s));
  }
  {
    const s = store({ a: [1] });
    const h = history(s);
    s.a.push(2);
    await sleep(20);
    stepsOf.arrayPush = h.length;
    obs.arrayPush = E(s, h);
  }
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    delete s.o.x;
    await sleep(20);
    stepsOf.nestedDelete = h.length;
    obs.nestedDelete = E(s, h);
  }
  {
    const s = store({ o: { p: { x: 0 } } });
    const h = history(s);
    s.o.p.x = 1;
    await sleep(20);
    stepsOf.deepNestedWrite = h.length;
    obs.deepNestedWrite = E(s, h);
  }
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    batch(() => { s.o.x = 1; });
    await sleep(20);
    stepsOf.nestedOnlyBatch = h.length;
    obs.nestedOnlyBatch = E(s, h);
  }
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    s.o = { x: 5 };
    await sleep(20);
    s.o.x = 6;
    await sleep(20);
    obs.nestedWriteAfterReplace = E(s, h);
  }
  const missed = ["nestedWrite", "arrayPush", "nestedDelete", "deepNestedWrite", "nestedOnlyBatch"].filter((k) => stepsOf[k] === 0);
  return {
    reproduced: missed.length > 0,
    classification: "fixed in PR #198 / jods@3.1.0 (not modelled by HistoryCore: one primitive top-level key)",
    detail: `nested s.o.x=1 -> ${obs.nestedWrite} (live ${obs.nestedWriteLive}); s.a.push(2) -> ${obs.arrayPush}; delete s.o.x -> ${obs.nestedDelete}; s.o.p.x=1 -> ${obs.deepNestedWrite}; nested-only batch -> ${obs.nestedOnlyBatch}; ${missed.length}/5 nested/array changes not recorded. Contrast: nested write after replace -> ${obs.nestedWriteAfterReplace}.`,
  };
});

// HIST-11: undo removes keys added after the target entry
await test("HIST-11", "[Fixed in PR #323 / jods@4.0.0] undo()/travelTo() does not remove keys that were added after the target entry; the next write then records an entry containing the leftover key", "src/history/core.ts:154-161 (go deletes all keys then restores descriptors from before)", async () => {
  const obs = {};
  let addedKeySurvives = false;
  let leftoverRecorded = false;
  {
    const s = store({ count: 0 });
    const h = history(s);
    s.extra = 1;
    await sleep(20);
    h.undo();
    await sleep(20);
    addedKeySurvives = "extra" in s;
    obs.addedKey = `${E(s, h)} live=${JSON.stringify(cloneData(s))}`;
    s.count = 3;
    await sleep(20);
    leftoverRecorded = "extra" in s;
    obs.afterNextWrite = `${E(s, h)} live=${JSON.stringify(cloneData(s))}`;
  }
  let nestedAddedSurvives = false;
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    s.o.y = 2;
    await sleep(20);
    h.undo();
    await sleep(20);
    nestedAddedSurvives = "y" in s.o;
    obs.nestedAddedKey = `${E(s, h)} live=${JSON.stringify(cloneData(s))}`;
  }
  let deletedKeyRestored = false;
  {
    const s = store({ count: 0, a: 1 });
    const h = history(s);
    s.count = 5;
    await sleep(20);
    delete s.a;
    await sleep(20);
    h.undo();
    await sleep(20);
    deletedKeyRestored = "a" in s;
    obs.deletedKey = `${E(s, h)} live=${JSON.stringify(cloneData(s))}`;
  }
  return {
    reproduced: addedKeySurvives,
    classification: "fixed in PR #323 / jods@4.0.0",
    detail: `store({count:0}); s.extra=1; undo() -> ${obs.addedKey} (extra removed: ${addedKeySurvives ? "NOT removed" : "removed"}); next write s.count=3 -> ${obs.afterNextWrite} (current state contains leftover extra: ${leftoverRecorded}). Nested added key s.o.y=2 survives undo(): ${nestedAddedSurvives} -> ${obs.nestedAddedKey}. Deleted top-level key restored by undo(): ${deletedKeyRestored} -> ${obs.deletedKey}.`,
  };
});

// Control checks (fail if control behavior breaks)
await test("HIST-C1", "Control: destroy() stops recording while undo() still works", "src/history/core.ts:190-195", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.count = 1; h.flush();
  s.count = 2; h.flush();
  h.destroy();
  s.count = 3;
  await sleep(20);
  const lenAfterDestroy = h.length;
  const a = E(s, h);
  h.undo(); await sleep(20);
  const controlOk = lenAfterDestroy === 2 && h.currentIndex === 1 && s.count === 1;
  return {
    reproduced: !controlOk,
    detail: `after destroy+write ${a} (len=${lenAfterDestroy}); undo -> ${E(s, h)} count=${s.count} (controlOk=${controlOk})`
  };
});
await test("HIST-C2", "Control: { active: false } records nothing and travel is disabled", "src/history/core.ts:67,178,199", async () => {
  const s = store({ count: 0 });
  const h = history(s, { active: false });
  s.count = 1;
  await sleep(20);
  h.undo();
  const controlOk = h.length === 0 && h.currentIndex === 0 && !h.canUndo && !h.canRedo && s.count === 1;
  return {
    reproduced: !controlOk,
    detail: `${E(s, h)} (len=${h.length}, idx=${h.currentIndex}, controlOk=${controlOk})`
  };
});

const errors = results.filter((r) => r.status === "ERROR").length;
const reproIds = new Set(results.filter((r) => r.reproduced).map((r) => r.id));
const unexpectedRepro = [...reproIds].filter((id) => !EXPECTED_REPRODUCED.has(id));
const missingRepro = [...EXPECTED_REPRODUCED].filter((id) => !reproIds.has(id));
console.log(`\nHistory summary: ${reproIds.size} of ${results.length} reproduced (${results.filter((r) => r.id.startsWith("HIST-C")).length} controls, ${errors} errors).`);
writeFileSync(resultsFile("repro-history.json"), JSON.stringify({ commit: COMMIT, reproduced: reproIds.size, errors, total: results.length, expectedReproduced: [...EXPECTED_REPRODUCED], results }, null, 2));

if (errors > 0 || unexpectedRepro.length > 0 || missingRepro.length > 0) {
  console.error(`repro-history mismatch: errors=${errors}, unexpectedRepro=${JSON.stringify(unexpectedRepro)}, missingRepro=${JSON.stringify(missingRepro)}`);
  process.exitCode = 1;
}
