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

const sync = { Peers: ["A", "B"], Paths: ["x", "ua", "ub"], WritersOf: "disjoint", MaxWrites: 3, MaxFaults: 0, FaultAt: "any", ResendOnOpen: false,
  Throttled: true, Batching: false, Reorder: false, SnapshotReset: true, ShallowMerge: true, SendLatest: false, EchoGuard: true, Blocked: [], FilterOut: true, FilterIn: true };
const fixed = { SnapshotReset: false, ShallowMerge: false };
const persist = { Tabs: ["T1"], Keys: ["a", "b"], OldData: true, Async: false, InOrder: true, MaxWrites: 3, CanUnload: false, CanClear: false,
  WritersOf: "any", CancelOnStop: false, LoadMerges: false, SaveOnSubscribe: true, SkipUnchanged: false, FlushOnStop: false, OneAtATime: false, SameDebounce: true };
const list = { Peers: ["A", "B"], InitLen: 2, MaxEdits: 3, Isolated: false, CloseGaps: false, Shrink: true };
const core = { Effects: ["e1", "e2", "e3"], MaxVal: 2, MaxOps: 5, MaxDepth: 1, KillAt: 3, Feedback: true, Order: "preact", Mut: "none" };
const CORE_ALL = ["GlitchFree", "NoMissedUpdate", "NoLostSubscription", "NoLeakedSubscription", "OncePerGeneration", "DeadNeverRuns", "Lazy"];

const row = (id, module, kind, expect, what, constants, invariants, repro) => ({ id, module, kind, expect, what, constants, invariants, repro });
export const ROWS = [
  // ---- jods/sync, two or three peers -----------------------------------
  row("S1", "SyncPeers", "holds", "pass", "throttle + batch, any writer, one socket close", { ...sync, WritersOf: "any", Batching: true, MaxWrites: 2, MaxFaults: 1 }, ["NoEcho"]),
  row("S1x", "SyncPeers", "can-fail", "fail", "remote patch does not update the baseline", { ...sync, WritersOf: "any", EchoGuard: false }, ["NoEcho"]),
  row("S2", "SyncPeers", "holds", "pass", "throttle: 0, no batching, each path has one writer", { ...sync, Throttled: false }, ["NoLostWrite", "Converged"]),
  row("S3", "SyncPeers", "bug", "fail", "default throttle, each path has one writer", sync, ["NoLostWrite"], "sync-1"),
  row("S3r", "SyncPeers", "repair", "pass", "same, baseline patched instead of reset", { ...sync, SnapshotReset: false }, ["NoLostWrite", "Converged", "NoEcho"]),
  row("S4", "SyncPeers", "bug", "fail", "batchUpdates, one writer, nested object", { ...sync, WritersOf: "single", Throttled: false, Batching: true }, ["NoLostWrite"], "sync-2"),
  row("S4r", "SyncPeers", "repair", "pass", "same, pending diffs merged deeply", { ...sync, WritersOf: "single", Throttled: false, Batching: true, ShallowMerge: false }, ["NoLostWrite", "Converged"]),
  row("S5", "SyncPeers", "repair", "pass", "both repairs, 3 peers, throttle + batch, each path has one writer", { ...sync, ...fixed, Peers: ["A", "B", "C"], Batching: true }, ["NoLostWrite", "Converged", "NoEcho"]),
  row("S6", "SyncPeers", "limit", "fail", "throttle: 0, two peers write the same path", { ...sync, WritersOf: "any", Throttled: false, MaxWrites: 2 }, ["Converged"], "sync-5"),
  row("S7", "SyncPeers", "limit", "fail", "throttle: 0, one writer, transport reorders", { ...sync, WritersOf: "single", Throttled: false, Reorder: true }, ["NoLostWrite"], "sync-6"),
  row("S8", "SyncPeers", "bug", "fail", "one writer, its socket closes and reopens", { ...sync, WritersOf: "single", MaxFaults: 1, FaultAt: "first" }, ["NoLostWrite"], "sync-3"),
  row("S8r", "SyncPeers", "repair", "pass", "same, subscriber re-run on open", { ...sync, WritersOf: "single", MaxFaults: 1, FaultAt: "first", ResendOnOpen: true }, ["NoLostWrite", "Converged"]),
  row("S9", "SyncPeers", "bug", "fail", "same with batchUpdates (flat state), subscriber re-run on open", { ...sync, Paths: ["x", "y"], WritersOf: "single", MaxFaults: 1, FaultAt: "first", ResendOnOpen: true, Batching: true }, ["NoLostWrite"], "sync-7"),
  row("S10", "SyncPeers", "limit", "fail", "one writer, a reader's socket closes and reopens, re-run on open", { ...sync, WritersOf: "single", MaxFaults: 1, FaultAt: "others", ResendOnOpen: true }, ["NoLostWrite"], "sync-8"),
  row("S12", "SyncPeers", "repair", "pass", "every sync repair, a batch diffs when it sends; one writer whose socket closes and reopens", { ...sync, ...fixed, WritersOf: "single", SendLatest: true, ResendOnOpen: true, Batching: true, MaxFaults: 1, FaultAt: "first" }, ["NoLostWrite", "Converged", "NoEcho"]),
  row("S13", "SyncPeers", "repair", "pass", "same, 3 peers, each path has one writer, reliable sockets", { ...sync, ...fixed, SendLatest: true, ResendOnOpen: true, Peers: ["A", "B", "C"], Batching: true }, ["NoLostWrite", "Converged", "NoEcho"]),
  row("S11", "SyncPeers", "holds", "pass", "first peer blocks x and u.b; throttle + batch, any writer", { ...sync, WritersOf: "any", Batching: true, Blocked: ["x", "ub"] }, ["NoLeak", "Guarded"]),
  row("S11x", "SyncPeers", "can-fail", "fail", "outgoing diffs not filtered", { ...sync, WritersOf: "any", Blocked: ["x"], FilterOut: false }, ["NoLeak"]),
  row("S11y", "SyncPeers", "can-fail", "fail", "incoming diffs not filtered", { ...sync, WritersOf: "any", Blocked: ["x"], FilterIn: false }, ["Guarded"]),
  // ---- jods/sync on arrays ----------------------------------------------
  row("L1", "SyncList", "holds", "pass", "peers take turns (nothing in flight when editing)", { ...list, Isolated: true, MaxEdits: 4 }, ["NoHoles", "Converged", "NoLostItem"]),
  row("L2", "SyncList", "bug", "fail", "concurrent remove and push", list, ["NoHoles"], "list-1"),
  row("L2r", "SyncList", "repair", "pass", "same, patch() closes gaps", { ...list, CloseGaps: true }, ["NoHoles"]),
  row("L3", "SyncList", "limit", "fail", "concurrent pushes", list, ["Converged"], "list-2"),
  row("L4", "SyncList", "limit", "fail", "concurrent pushes", list, ["NoLostItem"], "list-2"),
  // ---- jods/persist -----------------------------------------------------
  row("P1", "PersistTabs", "holds", "pass", "one tab, sync storage", persist, ["Durable", "NoClobber"]),
  row("P1x", "PersistTabs", "can-fail", "fail", "no save on subscribe, empty key", { ...persist, OldData: false, SaveOnSubscribe: false }, ["Durable"]),
  row("P2", "PersistTabs", "bug", "fail", "one tab, async storage", { ...persist, Async: true }, ["NoClobber"], "persist-1"),
  row("P2r", "PersistTabs", "repair", "pass", "same, hydration keeps keys written while loading", { ...persist, Async: true, LoadMerges: true }, ["NoClobber", "Durable"]),
  row("P3", "PersistTabs", "holds", "pass", "one tab, async storage that lands writes in order", { ...persist, Async: true }, ["Durable"]),
  row("P4", "PersistTabs", "bug", "fail", "one tab, async storage that may land writes out of order", { ...persist, Async: true, InOrder: false }, ["Durable"], "persist-2"),
  row("P4r", "PersistTabs", "repair", "pass", "same, one save in flight at a time per tab", { ...persist, Async: true, InOrder: false, OneAtATime: true }, ["Durable"]),
  row("P5", "PersistTabs", "bug", "fail", "stop() then clearPersisted()", { ...persist, CanClear: true }, ["ClearSticks"], "persist-3"),
  row("P5r", "PersistTabs", "repair", "pass", "same, stop() cancels the debounce timer", { ...persist, CanClear: true, CancelOnStop: true }, ["ClearSticks"]),
  row("P5s", "PersistTabs", "repair", "pass", "same, stop() saves what is waiting", { ...persist, CanClear: true, FlushOnStop: true }, ["ClearSticks"]),
  row("P9", "PersistTabs", "repair", "pass", "every persist repair, async storage that lands writes in any order", { ...persist, Async: true, InOrder: false, CanClear: true, SkipUnchanged: true, FlushOnStop: true, OneAtATime: true, LoadMerges: true }, ["NoClobber", "ClearSticks"]),
  row("P6", "PersistTabs", "limit", "fail", "the tab goes away inside the debounce window", { ...persist, CanUnload: true }, ["Durable"], "persist-4"),
  row("P7", "PersistTabs", "bug", "fail", "two tabs, only one ever writes", { ...persist, Tabs: ["T1", "T2"], WritersOf: "single" }, ["NoLostKey"], "persist-5"),
  row("P7r", "PersistTabs", "repair", "pass", "same, no save on subscribe", { ...persist, Tabs: ["T1", "T2"], WritersOf: "single", SaveOnSubscribe: false }, ["NoLostKey"]),
  row("P7s", "PersistTabs", "repair", "pass", "same, no save on start unless loading changed the value", { ...persist, Tabs: ["T1", "T2"], WritersOf: "single", SkipUnchanged: true }, ["NoLostKey"]),
  row("P7e", "PersistTabs", "repair", "pass", "same, nothing stored yet", { ...persist, Tabs: ["T1", "T2"], WritersOf: "single", SkipUnchanged: true, OldData: false }, ["NoLostKey"]),
  row("P1s", "PersistTabs", "repair", "pass", "one tab, no save on start unless loading changed the value", { ...persist, SkipUnchanged: true }, ["Durable", "NoClobber"]),
  row("P8", "PersistTabs", "limit", "fail", "two tabs write different keys, no save on subscribe", { ...persist, Tabs: ["T1", "T2"], WritersOf: "disjoint", SaveOnSubscribe: false }, ["NoLostKey"], "persist-6"),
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
  const only = process.argv.slice(2).find((a) => !a.startsWith("--") && !a.endsWith(".json"));
  const rows = ROWS.filter((r) => !only || r.module.includes(only) || r.id.includes(only));
  const results = [];
  let bad = 0;
  const t0 = Date.now();
  for (const r of rows) {
    const res = runTlc({ module: r.module, cfg: cfgText({ constants: r.constants, invariants: r.invariants }) });
    const got = res.broken ? "ERROR" : res.ok ? "pass" : "fail";
    const ok = got === r.expect;
    if (!ok) bad++;
    const trace = res.ok ? "" : traceActs(res.out).slice(1).map((a) => a.replace(/[<>" ]/g, "").replace(/,/g, ":")).join(" ");
    results.push({ id: r.id, module: r.module, kind: r.kind, properties: r.invariants, config: r.what, expect: r.expect, got, violated: res.violated, states: res.distinct, seconds: res.seconds, trace, repro: r.repro });
    console.log(`${ok ? "ok " : "BAD"} ${r.id.padEnd(5)} ${r.module.padEnd(11)} ${r.kind.padEnd(8)} ${got.padEnd(5)} ${String(res.distinct ?? "?").padStart(7)} states ${res.seconds.toFixed(1).padStart(5)} s  ${r.invariants.length > 3 ? r.invariants.length + " properties" : r.invariants.join(", ")}  [${r.what}]`);
    if (!res.ok && !res.broken) console.log(`          ${res.violated} violated by: ${trace}`);
    if (res.broken) console.log(res.out.split("\n").filter((l) => !l.startsWith("Picked up")).slice(-20).join("\n"));
  }
  const i = process.argv.indexOf("--json");
  if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(results, null, 2));
  console.log(`run: ${rows.length} checks, ${bad} unexpected, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(bad ? 1 : 0);
}
