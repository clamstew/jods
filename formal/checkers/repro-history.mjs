// History reproductions for TLC counterexamples of tla/HistoryCore.tla against
// clamstew/jods main @ 8482c1d9d51a5951c9b2a6121a738b428705261f (dist/history.js).
// Each case prints REPRODUCED / NOT_REPRO plus the observed values.
import { JODS_INDEX_URL, JODS_HISTORY_URL, JODS_BATCH_URL, resultsFile } from "./paths.mjs";
const { store, computed } = await import(JODS_INDEX_URL());
const { history } = await import(JODS_HISTORY_URL());
const { batch } = await import(JODS_BATCH_URL());
import { writeFileSync } from "node:fs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COMMIT = "8482c1d9d51a5951c9b2a6121a738b428705261f";
const E = (h) => JSON.stringify(h.getEntries().map((e) => e.state)) + "@" + h.getCurrentIndex();
const D = (s, k = "dbl") => {
  const raw = s.getState()[k];
  if (typeof raw === "function") {
    const v = s[k];
    return `computed(${s.count ? "x" + v / s.count : "?"})=${v}`;
  }
  return `plain=${String(raw)}`;
};
const isComputed = (s, k = "dbl") => typeof s.getState()[k] === "function";
const mult = (s) => (isComputed(s) && s.count ? s.dbl / s.count : null);

const results = [];
async function test(id, name, source, fn) {
  try {
    const out = await fn();
    results.push({ id, name, source, ...out });
    console.log(`[${out.reproduced ? "REPRODUCED" : "NOT_REPRO"}] ${id}: ${name}`);
    console.log("   ", out.detail);
  } catch (err) {
    results.push({ id, name, source, reproduced: false, error: String(err && err.stack || err) });
    console.log(`[ERROR] ${id}: ${name} -> ${err}`);
  }
}

// HIST-1: StateMatchesCurrentEntry / RecordingConsistent (main)
await test("HIST-1", "[Fixed in PR #206 / jods@3.1.1] Write synchronously after back()/travelTo() is silently not recorded (isTimeTraveling now cleared synchronously in finally)", "HistoryCore.StateMatchesCurrentEntry; core.ts:72-79,259,283,290 (fixed in 94119329 / #201)", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.count = 1; s.count = 2;
  h.undo();                 // idx 1, count 1
  s.count = 5;              // synchronous write inside the 10 ms window
  const immediate = E(h);
  await sleep(25);
  const after = E(h);
  const countAfter = s.count;
  s.count = 6;
  const next = E(h);
  return {
    reproduced: h.getEntries().every((e) => e.state.count !== 5),
    detail: `entries [0,1,2]@2; back -> @1; sync s.count=5 -> ${immediate}; after 25ms -> ${after} (count=${countAfter}); s.count=6 -> ${next}. Recorded count=5: ${h.getEntries().some((e) => e.state.count === 5)}.`
  };
});

// HIST-2: ComputedMatchesHistoryPosition (fallback to definitions[0])
await test("HIST-2", "undo() to an entry before a computed was defined leaves that computed on the store (travelTo never removes absent computed keys)", "HistoryCore.ComputedMatchesHistoryPosition; src/history/core.ts:453-482", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.count = 1;                                   // idx 1
  s.dbl = computed(() => s.count * 2);           // defined at idx 1
  await sleep(20);
  h.undo();                                      // idx 0: dbl did not exist yet
  await sleep(20);
  return {
    reproduced: isComputed(s),
    detail: `dbl defined at index 1; after back() to index 0: ${D(s)}, idx=${h.getCurrentIndex()} (expected plain/absent)`
  };
});

// HIST-3: deleted computed resurrected by travel to an index after the delete
await test("HIST-3", "[Fixed in PR #530 / jods@5.0.0] travelTo() an index after delete s.dbl resurrects the deleted computed", "HistoryCore.ComputedMatchesHistoryPosition; traps/delete.ts:27 (ck.delete, no registry tombstone), core.ts:314-327", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);   // idx 0
  s.count = 1;                          // idx 1
  delete s.dbl;                         // deleted at idx 1
  s.count = 2;                          // idx 2
  await sleep(20);
  const before = D(s);
  h.travelTo(2);
  await sleep(20);
  // travelTo(2) is a no-op when already at 2; go away and come back
  h.travelTo(1);
  await sleep(20);
  h.travelTo(2);
  await sleep(20);
  return {
    reproduced: isComputed(s),
    detail: `before travel: ${before} at ${E(h)}; travelTo(1) then travelTo(2) -> ${D(s)} (expected deleted)`
  };
});

// HIST-4: redefinition at the same index restores the earlier definition
await test("HIST-4", "[Fixed in PR #530 / jods@5.0.0] Two computed definitions assigned at the same history index: travel restores the earlier one", "computed-registry.ts:117-122 (strict > keeps first of equal historyIndex)", async () => {
  const s = store({ count: 1 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);   // idx 0
  s.dbl = computed(() => s.count * 3);   // idx 0 again
  s.count = 2;                          // idx 1
  await sleep(20);
  h.undo();
  await sleep(20);
  return {
    reproduced: mult(s) === 2,
    detail: `at idx 0 dbl redefined x2 then x3; after back(): ${D(s)} (expected x3)`
  };
});

// HIST-5: clear() leaves registry index stale
await test("HIST-5", "[Fixed in PR #530 / jods@5.0.0] After clear(), a redefined computed is stamped with the stale pre-clear registry index; undo() restores the old definition", "core.ts:387-408 (clear does not call setStoreHistoryIndex), computed-registry.ts:70", async () => {
  const s = store({ count: 1 });
  const h = history(s);
  s.dbl = computed(() => s.count * 2);   // idx 0
  s.count = 2; s.count = 3;             // idx 2
  h.clear();                            // [3]@0, registry index stays 2
  s.dbl = computed(() => s.count * 3);  // stamped 2
  await sleep(20);
  s.count = 4;                          // [3,4]@1
  h.undo();                             // @0
  await sleep(20);
  return {
    reproduced: mult(s) === 2,
    detail: `clear at idx 2, redefined dbl x3, write, back to cleared base: ${D(s)} at ${E(h)} (expected x3)`
  };
});

// HIST-6: maxEntries trimming keeps pre-trim registry index
await test("HIST-6", "After maxEntries trimming, a computed defined at the newest entry survives travelTo() an older entry (travelTo never removes absent computed keys)", "HistoryCore.ComputedMatchesHistoryPosition; src/history/core.ts:453-482", async () => {
  const s = store({ count: 0 });
  const h = history(s, { maxEntries: 3 });
  s.count = 1; s.count = 2; s.count = 3;   // trimmed to [1,2,3]@2, registry index 3
  const trimmed = E(h);
  s.dbl = computed(() => s.count * 2);     // defined at retained idx 2, stamped 3
  await sleep(20);
  h.travelTo(1);
  await sleep(20);
  const at1 = D(s);
  return {
    reproduced: isComputed(s),
    detail: `after trim ${trimmed}; dbl defined at retained idx 2; travelTo(1) -> ${at1} (expected absent)`
  };
});

// HIST-7: truncated future branch definitions survive
await test("HIST-7", "[Fixed in PR #530 / jods@5.0.0] Computed defined on a future branch that is truncated by a new write is still restored on the new branch", "core.ts:208-210 (truncate future entries; registry not truncated)", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.count = 1; s.count = 2;              // idx 2
  s.dbl = computed(() => s.count * 4);   // defined at idx 2
  await sleep(20);
  h.undo(); await sleep(20);             // idx 1
  delete s.dbl;                          // deleted on new branch
  s.count = 5;                           // truncates old idx 2, new idx 2
  await sleep(20);
  h.undo(); await sleep(20);             // idx 1 of new branch, where dbl was deleted
  return {
    reproduced: isComputed(s),
    detail: `new branch deleted dbl at idx 1; after back(): ${D(s)} at ${E(h)} (expected deleted)`
  };
});

// HIST-8: fixed in PR #116 / jods@2.4.0 (7a25a6c0). options.throttleMs > 0 now coalesces
// rapid writes into a trailing snapshot when the window elapses (scheduleCapture 135-150,
// flushPendingCapture 153-170).
await test("HIST-8", "[Fixed in PR #116 / jods@2.4.0] options.throttleMs > 0 does not coalesce writes; every write creates an entry", "core.ts:36-42,105-140 (throttleMs coalesces into trailing snapshot; fixed in 7a25a6c0)", async () => {
  const s = store({ count: 0 });
  const h = history(s, { throttleMs: 40 });
  s.count = 1; s.count = 2; s.count = 3;
  const duringWindow = h.getEntries().length;
  await sleep(70);
  const afterWindow = h.getEntries().length;
  const finalState = E(h);
  const trailingCount = h.getEntries()[1]?.state.count;
  h.destroy();
  return {
    reproduced: duringWindow !== 1 || afterWindow !== 2 || trailingCount !== 3,
    classification: "fixed on main in PR #116 / jods@2.4.0 (7a25a6c0)",
    detail: `throttleMs=40, three synchronous writes: during window entries=${duringWindow}, after window ${finalState} (expected 1 during window, 2 after with trailing count=3)`
  };
});

// HIST-9: computed assigned inside a batch is not registered.
// On main @ 40597ec this reproduced: the batch-assigned computed was not in ck, so
// overwriting it with a plain 7 succeeded, and travelTo(1) did not restore the
// computed. Since the #94-#101 stack the set trap registers computed assignments
// inside a batch (set.ts:86-91), and a plain overwrite of a computed throws. The
// check therefore also replaces the batch-assigned computed with another computed
// and travels back, which restores the batch-assigned definition only if it was
// registered.
await test("HIST-9", "[Fixed in PR #530 / jods@5.0.0] Computed assigned inside batch(store, fn) is not registered for history; replacing it and travelling back does not restore it", "traps/set.ts:86-91 (computed assignment registers the definition, also inside a batch since a2af28f)", async () => {
  const s = store({ count: 1 });                           // count 1 so dbl / count reveals the multiplier
  const h = history(s);
  batch(s, () => { s.dbl = computed(() => s.count * 3); });  // idx 0
  const assigned = D(s);
  s.count = 2;                                             // idx 1
  await sleep(20);
  s.dbl = computed(() => s.count * 5);                     // replace with computed x5 (idx 1)
  await sleep(20);
  s.count = 3;                                             // idx 2
  await sleep(20);
  let plainOverwrite;
  try {
    s.dbl = 7;
    plainOverwrite = "succeeded";
  } catch (err) {
    plainOverwrite = "threw (" + err.message + ")";
  }
  await sleep(20);
  h.travelTo(0);                                           // before the replacement: expect computed x3
  await sleep(20);
  const restored = isComputed(s) && mult(s) === 3;
  return {
    reproduced: !restored,
    status: restored ? "FIXED on a2af28f: batch-assigned computed is registered and restored" : "REPRODUCED",
    detail: "batch-assigned " + assigned + "; replaced with computed x5; plain overwrite " + plainOverwrite + "; travelTo(0) -> " + D(s) + " at " + E(h) + " (expected computed x3)"
  };
});

// HIST-10 (blind review H-NEW-A): FIXED in PR #198 / 04d6d324 (jods@3.1.0).
// History now compares store.getState() against the detached lastProcessedState JSON and deep-cloned previousEntry.state.
await test("HIST-10", "[Fixed in PR #198 / jods@3.1.0] Nested writes, nested deletes and array mutations are not recorded as history entries", "core.ts:66-100,151-194 (compares detached lastProcessedState and deep-cloned previousEntry.state; fixed in 04d6d324)", async () => {
  const obs = {};
  const count = (k) => JSON.parse(obs[k].split("@")[0]).length;
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    s.o.x = 1;
    await sleep(20);
    obs.nestedWrite = E(h);
    obs.nestedWriteLive = JSON.stringify(s.getState());
  }
  {
    const s = store({ a: [1] });
    const h = history(s);
    s.a.push(2);
    await sleep(20);
    obs.arrayPush = E(h);
  }
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    delete s.o.x;
    await sleep(20);
    obs.nestedDelete = E(h);
  }
  {
    const s = store({ o: { p: { x: 0 } } });
    const h = history(s);
    s.o.p.x = 1;
    await sleep(20);
    obs.deepNestedWrite = E(h);
  }
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    batch(s, () => { s.o.x = 1; });
    await sleep(20);
    obs.nestedOnlyBatch = E(h);
  }
  // Contrast: after setState replaced the nested object, later nested writes are recorded.
  {
    const s = store({ o: { x: 0 } });
    const h = history(s);
    s.o = { x: 5 };
    await sleep(20);
    s.o.x = 6;
    await sleep(20);
    obs.nestedWriteAfterSetState = E(h);
  }
  const missed = ["nestedWrite", "arrayPush", "nestedDelete", "deepNestedWrite", "nestedOnlyBatch"].filter((k) => count(k) === 1);
  return {
    reproduced: missed.length > 0,
    classification: "fixed in PR #198 / jods@3.1.0 (not modelled by HistoryCore: one primitive top-level key)",
    detail: `nested s.o.x=1 -> ${obs.nestedWrite} (live ${obs.nestedWriteLive}); s.a.push(2) -> ${obs.arrayPush}; delete s.o.x -> ${obs.nestedDelete}; s.o.p.x=1 -> ${obs.deepNestedWrite}; nested-only batch -> ${obs.nestedOnlyBatch}; ${missed.length}/5 nested/array changes not recorded (expected a new entry each). Contrast: nested write after setState -> ${obs.nestedWriteAfterSetState} (recorded).`,
  };
});

// HIST-11 (blind review H-NEW-B): undo does not remove keys added after the target entry
await test("HIST-11", "[Fixed in PR #323 / jods@4.0.0] back()/travelTo() does not remove keys that were added after the target entry; the next write then records an entry containing the leftover key", "core.ts:272 (travelTo restores with setState); state.ts:106-187 (setState only writes keys present in the snapshot)", async () => {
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
    obs.addedKey = `${E(h)} live=${JSON.stringify(s.getState())}`;
    s.count = 3;
    await sleep(20);
    leftoverRecorded = "extra" in h.getEntries()[h.getCurrentIndex()].state;
    obs.afterNextWrite = E(h);
  }
  let nestedAddedSurvives = false;
  {
    const s = store({ count: 0, o: { x: 1 } });
    const h = history(s);
    s.o.y = 2;              // recorded directly since PR #198 (HIST-10 fixed)
    await sleep(20);
    h.undo();
    await sleep(20);
    nestedAddedSurvives = "y" in s.o;
    obs.nestedAddedKey = `${E(h)} live=${JSON.stringify(s.getState())}`;
  }
  // Deleted keys: check whether back() restores a top-level key deleted later.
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
    obs.deletedKey = `${E(h)} live=${JSON.stringify(s.getState())}`;
  }
  return {
    reproduced: addedKeySurvives,
    classification: "new history bug (not modelled by HistoryCore: one primitive top-level key)",
    detail: `store({count:0}); s.extra=1; back() -> ${obs.addedKey} (extra removed: ${addedKeySurvives ? "NOT removed" : "removed"}); next write s.count=3 -> ${obs.afterNextWrite} (current entry contains leftover extra: ${leftoverRecorded}). Nested added key s.o.y=2 survives back(): ${nestedAddedSurvives} -> ${obs.nestedAddedKey}. Deleted top-level key restored by back(): ${deletedKeyRestored} -> ${obs.deletedKey}.`,
  };
});

// Control checks
await test("HIST-C1", "Control: destroy() stops recording while back() still works", "core.ts:413-424", async () => {
  const s = store({ count: 0 });
  const h = history(s);
  s.count = 1; s.count = 2; h.destroy(); s.count = 3;
  const a = E(h);
  h.undo(); await sleep(20);
  return { reproduced: false, detail: `after destroy+write ${a}; back -> ${E(h)} count=${s.count}` };
});
await test("HIST-C2", "Control: { active: false } records nothing and travel is disabled", "core.ts:34,47,247-257", async () => {
  const s = store({ count: 0 });
  const h = history(s, { active: false });
  s.count = 1;
  return { reproduced: false, detail: `${E(h)}` };
});

const repro = results.filter((r) => r.reproduced).length;
console.log(`\nHistory summary: ${repro} of ${results.length} reproduced (${results.filter(r=>r.id.startsWith('HIST-C')).length} controls).`);
writeFileSync(resultsFile("repro-history.json"), JSON.stringify({ commit: COMMIT, results }, null, 2));
