// Checks every property of formal/protocols with TLC and compares the
// result with what is expected.  Exits 1 when anything differs: a property
// expected to hold that fails, an expected counterexample that is gone, or
// a TLC error (which is never counted as a counterexample).
//
//   node run.mjs            check everything, print the table
//   node run.mjs --json F   also write the results to F
//   node run.mjs Sync       only rows whose model or id contains "Sync"
//
// Row kinds:
//   holds     the property holds for the code as it is today
//   bug       the property fails for today's code; `repro` names the JS reproduction
//   limit     the property fails by design; documented, with a JS reproduction
//   repair    the property holds once one rule of the model is changed (a proposed fix)
//   can-fail  one rule is broken on purpose and the property must fail (the check has teeth)
import { writeFileSync } from "node:fs";
import { cfgText, runTlc, traceActs } from "./tlc.mjs";
import { today } from "./today.mjs";

const sync = { Peers: ["A", "B"], Paths: ["x", "ua", "ub"], WritersOf: "disjoint", MaxWrites: 3, MaxFaults: 0, FaultAt: "any",
  Throttled: true, Batching: false, Reorder: false, Blocked: [], ...today("SyncPeers") };
const persist = { Tabs: ["T1"], Keys: ["a", "b"], OldData: true, OldValue: 9, Async: false, InOrder: true, MaxWrites: 3, CanUnload: false, CanClear: false,
  WritersOf: "any", SameDebounce: true, PerKeyMerge: false, Locked: true, Stamp: [], Deletes: [], ...today("PersistTabs") };
const local = { ...persist, Tabs: ["T1", "T2"], PerKeyMerge: true };
const versions = { MaxEdits: 5, MaxOpens: 3, ...today("PersistVersions") };
const both = { Peers: ["T1", "T2"], Tabs: ["T1", "T2"], Writers: ["T1"], MaxWrites: 2, MaxSends: 99, Takes: true, ...today("PersistSync") };
const list = { Peers: ["A", "B"], InitLen: 2, MaxEdits: 3, Isolated: false, ...today("SyncList") };
const core = { Effects: ["e1", "e2", "e3"], MaxVal: 2, MaxOps: 5, MaxDepth: 1, KillAt: 3, Feedback: true, Order: "preact", Mut: "none" };
const CORE_ALL = ["GlitchFree", "NoMissedUpdate", "NoLostSubscription", "NoLeakedSubscription", "OncePerGeneration", "DeadNeverRuns", "Lazy"];

const row = (id, module, kind, expect, what, constants, invariants, repro) => ({ id, module, kind, expect, what, constants, invariants, repro });
const TEMPORAL = new Set(["Settles"]); // properties about whole runs, not about one state
export const ROWS = [
  // ---- jods/sync, two or three peers -----------------------------------
  row("S1", "SyncPeers", "holds", "pass", "throttle + batch, any writer, one socket close", { ...sync, WritersOf: "any", Batching: true, MaxWrites: 2, MaxFaults: 1 }, ["NoEcho"]),
  row("S1x", "SyncPeers", "can-fail", "fail", "remote patch does not update the baseline", { ...sync, WritersOf: "any", EchoGuard: false }, ["NoEcho"]),
  row("S2", "SyncPeers", "holds", "pass", "throttle: 0, no batching, each path has one writer", { ...sync, Throttled: false }, ["NoLostWrite", "Converged"]),
  row("S3", "SyncPeers", "holds", "pass", "default throttle, each path has one writer", sync, ["NoLostWrite", "Converged", "NoEcho"]),
  row("S3x", "SyncPeers", "can-fail", "fail", "same, a remote patch resets the baseline", { ...sync, SnapshotReset: true }, ["NoLostWrite"]),
  row("S4", "SyncPeers", "holds", "pass", "batchUpdates, one writer, nested object", { ...sync, WritersOf: "single", Throttled: false, Batching: true }, ["NoLostWrite", "Converged"]),
  row("S4x", "SyncPeers", "can-fail", "fail", "same, a batch collects diffs and merges them shallowly", { ...sync, WritersOf: "single", Throttled: false, Batching: true, SendLatest: false, ShallowMerge: true }, ["NoLostWrite"]),
  row("S5", "SyncPeers", "holds", "pass", "3 peers, throttle + batch, each path has one writer", { ...sync, Peers: ["A", "B", "C"], Batching: true }, ["NoLostWrite", "Converged", "NoEcho"]),
  row("S6", "SyncPeers", "limit", "fail", "throttle: 0, two peers write the same path", { ...sync, WritersOf: "any", Throttled: false, MaxWrites: 2 }, ["Converged"], "sync-5"),
  row("S7", "SyncPeers", "limit", "fail", "throttle: 0, one writer, transport reorders", { ...sync, WritersOf: "single", Throttled: false, Reorder: true }, ["NoLostWrite"], "sync-6"),
  row("S8", "SyncPeers", "holds", "pass", "one writer, its socket closes and reopens", { ...sync, WritersOf: "single", MaxFaults: 1, FaultAt: "first" }, ["NoLostWrite", "Converged"]),
  row("S8x", "SyncPeers", "can-fail", "fail", "same, nothing is sent on open", { ...sync, WritersOf: "single", MaxFaults: 1, FaultAt: "first", ResendOnOpen: false }, ["NoLostWrite"]),
  row("S9", "SyncPeers", "holds", "pass", "same as S8 with batchUpdates", { ...sync, WritersOf: "single", MaxFaults: 1, FaultAt: "first", Batching: true }, ["NoLostWrite", "Converged", "NoEcho"]),
  row("S9x", "SyncPeers", "can-fail", "fail", "same, a batch keeps the diffs it collected", { ...sync, Paths: ["x", "y"], WritersOf: "single", MaxFaults: 1, FaultAt: "first", Batching: true, SendLatest: false }, ["NoLostWrite"]),
  row("S10", "SyncPeers", "limit", "fail", "one writer, a reader's socket closes and reopens", { ...sync, WritersOf: "single", MaxFaults: 1, FaultAt: "others" }, ["NoLostWrite"], "sync-8"),
  row("S11", "SyncPeers", "holds", "pass", "first peer blocks x and u.b; throttle + batch, any writer", { ...sync, WritersOf: "any", Batching: true, Blocked: ["x", "ub"] }, ["NoLeak", "Guarded"]),
  row("S11x", "SyncPeers", "can-fail", "fail", "outgoing diffs not filtered", { ...sync, WritersOf: "any", Blocked: ["x"], FilterOut: false }, ["NoLeak"]),
  row("S11y", "SyncPeers", "can-fail", "fail", "incoming diffs not filtered", { ...sync, WritersOf: "any", Blocked: ["x"], FilterIn: false }, ["Guarded"]),
  // ---- jods/sync on arrays ----------------------------------------------
  row("L1", "SyncList", "holds", "pass", "peers take turns (nothing in flight when editing)", { ...list, Isolated: true, MaxEdits: 4 }, ["NoHoles", "Converged", "NoLostItem"]),
  row("L2", "SyncList", "holds", "pass", "concurrent remove and push", list, ["NoHoles"]),
  row("L2x", "SyncList", "can-fail", "fail", "same, patch() leaves gaps", { ...list, CloseGaps: false }, ["NoHoles"]),
  row("L3", "SyncList", "limit", "fail", "concurrent pushes", list, ["Converged"], "list-2"),
  row("L4", "SyncList", "limit", "fail", "concurrent pushes", list, ["NoLostItem"], "list-2"),
  // ---- jods/persist -----------------------------------------------------
  row("P1", "PersistTabs", "holds", "pass", "one tab, sync storage", persist, ["Durable", "NoClobber"]),
  row("P1x", "PersistTabs", "can-fail", "fail", "no save on subscribe, empty key", { ...persist, OldData: false, SaveOnSubscribe: false }, ["Durable"]),
  row("P2", "PersistTabs", "holds", "pass", "one tab, async storage", { ...persist, Async: true }, ["NoClobber", "Durable"]),
  row("P2x", "PersistTabs", "can-fail", "fail", "same, loaded data replaces what was written meanwhile", { ...persist, Async: true, LoadMerges: false }, ["NoClobber"]),
  row("P3", "PersistTabs", "holds", "pass", "one tab, async storage that lands writes in order", { ...persist, Async: true }, ["Durable"]),
  row("P4", "PersistTabs", "holds", "pass", "one tab, async storage that may land writes out of order", { ...persist, Async: true, InOrder: false }, ["Durable"]),
  row("P4x", "PersistTabs", "can-fail", "fail", "same, saves are not kept one at a time", { ...persist, Async: true, InOrder: false, OneAtATime: false }, ["Durable"]),
  row("P5", "PersistTabs", "holds", "pass", "stop() then clearPersisted()", { ...persist, CanClear: true }, ["ClearSticks"]),
  row("P5x", "PersistTabs", "can-fail", "fail", "same, stop() leaves the timer armed", { ...persist, CanClear: true, FlushOnStop: false }, ["ClearSticks"]),
  row("P9", "PersistTabs", "holds", "pass", "one tab, async storage that lands writes in any order, clear after stop", { ...persist, Async: true, InOrder: false, CanClear: true }, ["NoClobber", "ClearSticks"]),
  row("P6", "PersistTabs", "limit", "fail", "the tab goes away inside the debounce window", { ...persist, CanUnload: true }, ["Durable"], "persist-4"),
  row("P7", "PersistTabs", "holds", "pass", "two tabs, only one ever writes", { ...persist, Tabs: ["T1", "T2"], WritersOf: "single" }, ["NoLostKey"]),
  row("P7e", "PersistTabs", "holds", "pass", "same, nothing stored yet", { ...persist, Tabs: ["T1", "T2"], WritersOf: "single", OldData: false }, ["NoLostKey"]),
  row("P7x", "PersistTabs", "can-fail", "fail", "same as P7, a tab saves on start", { ...persist, Tabs: ["T1", "T2"], WritersOf: "single", SkipUnchanged: false }, ["NoLostKey"]),
  row("P8", "PersistTabs", "limit", "fail", "two tabs write different keys", { ...persist, Tabs: ["T1", "T2"], WritersOf: "disjoint" }, ["NoLostKey"], "persist-6"),
  // ---- jods/persist/local, two tabs --------------------------------------
  row("M1", "PersistTabs", "holds", "pass", "persist/local, two tabs write different keys", { ...local, WritersOf: "disjoint" }, ["NoLostKey", "Agree"]),
  row("M1e", "PersistTabs", "holds", "pass", "same, nothing stored yet", { ...local, WritersOf: "disjoint", OldData: false }, ["NoLostKey", "Agree"]),
  row("M1x", "PersistTabs", "can-fail", "fail", "same as M1, no merge per key", { ...local, WritersOf: "disjoint", PerKeyMerge: false }, ["NoLostKey"]),
  row("M2", "PersistTabs", "holds", "pass", "persist/local, two tabs write the same keys", local, ["LastSaveWins", "Agree"]),
  row("M2x", "PersistTabs", "can-fail", "fail", "same, a stored value replaces an unsaved one", { ...local, KeepUnsaved: false }, ["LastSaveWins"]),
  row("M3", "PersistTabs", "limit", "fail", "persist/local, different keys, two saves overlap (no lock)", { ...local, WritersOf: "disjoint", Locked: false }, ["NoLostKey"], "persist-7"),
  row("M4", "PersistTabs", "holds", "pass", "same as M3, but the tabs show the same in the end", { ...local, WritersOf: "disjoint", Locked: false }, ["Agree"]),
  row("M4x", "PersistTabs", "can-fail", "fail", "same as M4, a stored value replaces an unsaved one", { ...local, WritersOf: "disjoint", Locked: false, KeepUnsaved: false }, ["Agree"]),
  row("M5", "PersistTabs", "holds", "pass", "persist/local, a subscriber in each tab writes its own value to b", { ...local, OldData: false, Stamp: ["b"] }, ["NoAnswers", "NoLostKey"]),
  row("M5x", "PersistTabs", "can-fail", "fail", "same, that value counts as a change of this tab", { ...local, OldData: false, Stamp: ["b"], AbsorbAnswers: false }, ["NoAnswers"]),
  row("M6", "PersistTabs", "holds", "pass", "same as M1, a save may come early: the page is hidden or closes", { ...local, WritersOf: "disjoint", SameDebounce: false }, ["NoLostKey", "Agree"]),
  row("M7", "PersistTabs", "holds", "pass", "same as M2, a save may come early", { ...local, SameDebounce: false }, ["LastSaveWins", "Agree"]),
  row("M8", "PersistTabs", "holds", "pass", "same as M2, b can be deleted, and the start values are stored", { ...local, OldValue: 0, Deletes: ["b"] }, ["LastSaveWins", "Agree"]),
  row("M8x", "PersistTabs", "can-fail", "fail", "same, a tab does not note a stored value that it has already", { ...local, OldValue: 0, Deletes: ["b"], NotesEqual: false }, ["Agree"]),
  // ---- jods/persist/local, tabs with two versions of an app ---------------
  row("V1", "PersistVersions", "holds", "pass", "an old tab stays open while new ones come and go", versions, ["BackedUp"]),
  row("V1x", "PersistVersions", "can-fail", "fail", "same, no backup of what another version saved (4.5.0)", { ...versions, BackUpOther: false }, ["BackedUp"]),
  // PersistVersions tracks only the first backup. #662 (fix for #317, fixed in
  // jods@6.2.0) adds .backup2 for the latest backup, which fixes persist-8.
  // .backup2 is overwritten by a later backup, so saved edits can still be gone.
  row("V2", "PersistVersions", "limit", "fail", "same as V1, both keep saving: the model tracks only the first backup; persist-8 fixed by #662", versions, ["NothingGone"], "persist-8"),
  // ---- persist and sync on one store --------------------------------------
  row("B1", "PersistSync", "holds", "pass", "persist/local and sync, one tab and another device", { ...both, Tabs: ["T1"] }, ["LastWrite", "Settles"]),
  row("B2", "PersistSync", "holds", "pass", "persist/local and sync, two tabs, one of them writes", both, ["LastWrite"]),
  row("B2x", "PersistSync", "can-fail", "fail", "same, persist/local still takes from other tabs while synced", { ...both, TakeFromTabs: true }, ["LastWrite"]),
  row("B3", "PersistSync", "holds", "pass", "same, the tabs come to rest", both, ["Settles"]),
  row("B3x", "PersistSync", "can-fail", "fail", "same, persist/local still takes from other tabs while synced", { ...both, TakeFromTabs: true }, ["Settles"]),
  row("B4", "PersistSync", "repair", "pass", "TakeFromTabs still on: sync does not send what came from storage", { ...both, TakeFromTabs: true, SendTaken: false }, ["Settles"]),
  row("B4x", "PersistSync", "can-fail", "fail", "that rule alone does not repair LastWrite", { ...both, TakeFromTabs: true, SendTaken: false }, ["LastWrite"]),
  row("B5", "PersistSync", "holds", "pass", "jods/persist (not local) and sync, two tabs, one of them writes", { ...both, MaxWrites: 3, Takes: false }, ["LastWrite", "Settles"]),
  row("B6", "PersistSync", "holds", "pass", "same, another device writes", { ...both, Peers: ["T1", "T2", "D"], Writers: ["D"], Takes: false }, ["LastWrite", "Settles"]),
  // ---- LazyCore: the future core ----------------------------------------
  row("C1", "LazyCore", "holds", "pass", "5 calls, batches, kill and feedback effects, Preact order", core, CORE_ALL),
  row("C2", "LazyCore", "holds", "pass", "same, subscription order", { ...core, Order: "fifo" }, CORE_ALL),
  row("C3", "LazyCore", "holds", "pass", "4 calls, nested batches", { ...core, MaxOps: 4, MaxDepth: 2 }, CORE_ALL),
  row("C4", "LazyCore", "holds", "pass", "5 calls, no batches", { ...core, MaxDepth: 0 }, ["NoSpuriousRun"]),
  row("C5", "LazyCore", "limit", "fail", "batches with a computed read inside", core, ["NoSpuriousRun"], "core-1"),
  row("C6x", "LazyCore", "can-fail", "fail", "noOutdated", { ...core, MaxOps: 3, Mut: "noOutdated" }, ["GlitchFree"]),
  row("C7x", "LazyCore", "can-fail", "fail", "trustCache", { ...core, MaxOps: 3, Mut: "trustCache" }, ["GlitchFree"]),
  row("C8x", "LazyCore", "can-fail", "fail", "noRetrack", { ...core, MaxOps: 3, Mut: "noRetrack" }, ["NoMissedUpdate"]),
  row("C9x", "LazyCore", "can-fail", "fail", "noRetrack", { ...core, MaxOps: 3, Mut: "noRetrack" }, ["NoLostSubscription"]),
  row("C10x", "LazyCore", "can-fail", "fail", "noParentBump", { ...core, MaxOps: 3, Mut: "noParentBump" }, ["NoMissedUpdate"]),
  row("C11x", "LazyCore", "can-fail", "fail", "leakSub", { ...core, MaxOps: 3, Mut: "leakSub" }, ["NoLeakedSubscription"]),
  row("C12x", "LazyCore", "can-fail", "fail", "zombie", { ...core, MaxOps: 3, Mut: "zombie" }, ["DeadNeverRuns"]),
  row("C13x", "LazyCore", "can-fail", "fail", "noCutoff", { ...core, MaxOps: 3, MaxDepth: 0, Mut: "noCutoff" }, ["NoSpuriousRun"]),
  row("C14x", "LazyCore", "can-fail", "fail", "noReconcile", { ...core, MaxOps: 4, Effects: ["e3"], Mut: "noReconcile" }, ["NoSpuriousRun"]),
  row("C15x", "LazyCore", "can-fail", "fail", "dupQueue", { ...core, MaxOps: 4, Mut: "dupQueue" }, ["OncePerGeneration"]),
  row("C16x", "LazyCore", "can-fail", "fail", "eager", { ...core, MaxOps: 3, Effects: ["e1"], Mut: "eager" }, ["Lazy"]),
];

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const i = process.argv.indexOf("--json");
  const jsonFile = i > 0 ? process.argv[i + 1] : undefined;
  if (i > 0 && !jsonFile) throw new Error("--json needs a file name");
  const only = process.argv.slice(2).find((a) => !a.startsWith("--") && a !== jsonFile);
  const rows = ROWS.filter((r) => !only || r.module.includes(only) || r.id.includes(only));
  if (!rows.length) throw new Error(`no row matches "${only}"`);
  const results = [];
  let bad = 0;
  const t0 = Date.now();
  for (const r of rows) {
    const res = runTlc({ module: r.module, cfg: cfgText({ constants: r.constants, invariants: r.invariants.filter((p) => !TEMPORAL.has(p)), properties: r.invariants.filter((p) => TEMPORAL.has(p)) }) });
    const got = res.broken ? "ERROR" : res.ok ? "pass" : "fail";
    const ok = got === r.expect;
    if (!ok) bad++;
    const trace = res.ok ? "" : traceActs(res.out).slice(1).map((a) => a.replace(/[<>" ]/g, "").replace(/,/g, ":")).join(" ");
    results.push({ id: r.id, module: r.module, kind: r.kind, properties: r.invariants, config: r.what, expect: r.expect, got, violated: res.violated, states: res.distinct, seconds: res.seconds, trace, repro: r.repro });
    console.log(`${ok ? "ok " : "BAD"} ${r.id.padEnd(5)} ${r.module.padEnd(11)} ${r.kind.padEnd(8)} ${got.padEnd(5)} ${String(res.distinct ?? "?").padStart(7)} states ${res.seconds.toFixed(1).padStart(5)} s  ${r.invariants.length > 3 ? r.invariants.length + " properties" : r.invariants.join(", ")}  [${r.what}]`);
    if (!res.ok && !res.broken) console.log(`          ${res.violated} violated by: ${trace}`);
    if (res.broken) console.log(res.out.split("\n").filter((l) => !l.startsWith("Picked up")).slice(-20).join("\n"));
  }
  if (jsonFile) writeFileSync(jsonFile, JSON.stringify(results, null, 2));
  console.log(`run: ${rows.length} checks, ${bad} unexpected, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(bad ? 1 : 0);
}
