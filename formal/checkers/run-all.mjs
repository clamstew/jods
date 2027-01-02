// Master TLC runner pinned to main @ 795fe5753 (jods@7.0.0; the TLA+ models do not import the JS build).
// Pins commit SHA + spec SHA-256 hashes and runs TLC on all 8 core models (default mode main; historical modes main_7c170c46, main_9ebb8751, main_97921d84, main_f4c60f9, main_40597ec, main_e857da1, and fixed modes; HistoryCore modes v610, v600, pr650a).
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const COMMIT = "795fe5753f573a3cdbe03db1802c6c3251fc431d";
import { FORMAL_ROOT as ROOT, TLA_DIR, resolveTla2toolsJar, resolveJava, resultsFile } from "./paths.mjs";
const JAR = resolveTla2toolsJar();
const JAVA = resolveJava();
// TLC 1.7.4, used by CI, does not support -noGenerateSpecTE.
let supportsNoGenerateSpecTE = true;

function sha256(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

const specFiles = [
  "tla/StoreCore.tla",
  "tla/StoreCore.cfg",
  "tla/ComputedCore.tla",
  "tla/ComputedCore.cfg",
  "tla/MultiStoreBatch.tla",
  "tla/MultiStoreBatch.cfg",
  "tla/NestedAndNotify.tla",
  "tla/NestedAndNotify.cfg",
  "tla/DynamicDeps.tla",
  "tla/DynamicDeps.cfg",
  "tla/ComputedEdgeCases.tla",
  "tla/ComputedEdgeCases.cfg",
  "tla/ElementBinding.tla",
  "tla/ElementBinding.cfg",
  "tla/StoreCoreTrace.tla",
  "tla/ComputedCoreTrace.tla",
  "tla/MultiStoreBatchTrace.tla",
  "tla/HistoryCore.tla",
  "tla/HistoryCore.cfg",
  "tla/HistoryCorePr650a.cfg",
  "tla/HistoryCoreV600.cfg",
  "tla/HistoryCoreTrace.tla",
];

const specHashes = {};
for (const rel of specFiles) {
  specHashes[rel] = sha256(path.join(ROOT, rel));
}

function runTlcCheck(specName, modeLabel, baseCfg, checkKind, propName) {
  const safeMode = modeLabel.replace(/[^a-zA-Z0-9_]/g, "_");
  const cfgPath = `/tmp/tlc_pin_${specName}_${safeMode}_${propName}.cfg`;
  writeFileSync(cfgPath, `${baseCfg}\n${checkKind}\n    ${propName}\n`);
  let out = "";
  for (;;) {
    try {
      out = execFileSync(
        JAVA,
        [
          "-XX:+UseParallelGC",
          "-cp",
          JAR,
          "tlc2.TLC",
          "-deadlock",
          "-workers",
          "auto",
          "-cleanup",
          ...(supportsNoGenerateSpecTE ? ["-noGenerateSpecTE"] : []),
          "-config",
          cfgPath,
          `${specName}.tla`,
        ],
        { cwd: TLA_DIR, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }
      );
    } catch (err) {
      out = String(err.stdout || "") + String(err.stderr || "");
    }
    if (supportsNoGenerateSpecTE && out.includes("unrecognized option: -noGenerateSpecTE")) {
      supportsNoGenerateSpecTE = false;
      continue;
    }
    break;
  }
  const passed = out.includes("Model checking completed. No error has been found.");
  const m = out.match(/(\d+) states generated, (\d+) distinct states found/);
  const errLine = out.match(/Error: (Invariant|Temporal properties)[^\n]*/);
  return {
    spec: specName,
    mode: modeLabel,
    property: propName,
    kind: checkKind,
    passed,
    statesGenerated: m ? Number(m[1]) : null,
    distinctStates: m ? Number(m[2]) : null,
    error: errLine ? errLine[0] : null,
  };
}

const storeBaseFor = (mode) => `SPECIFICATION Spec
CONSTANTS
    Keys = {"a", "b"}
    Vals = {0, 1}
    Subs = {"s1", "s2"}
    MaxBatchDepth = 2
    MaxSteps = 4
    Mode = "${mode}"`;
const storeBase = storeBaseFor("main_e857da1");
const storeMain = storeBaseFor("main");

const computedBaseFor = (mode) => `SPECIFICATION Spec
CONSTANTS
    Vals = {0, 1, 2}
    MaxSteps = 6
    Mode = "${mode}"`;
const computedBase = computedBaseFor("main_e857da1");
const computedMain = computedBaseFor("main");

const multiBaseFor = (mode) => `SPECIFICATION Spec
CONSTANTS
    Stores = {"A", "B"}
    Vals = {0, 1}
    MaxStackDepth = 2
    MaxOps = 5
    Mode = "${mode}"`;
const multiBase = multiBaseFor("main_e857da1");
const multiMain = multiBaseFor("main");

const nestedCfg = (mode) => `SPECIFICATION Spec
CONSTANTS
    Vals = {0, 1, 2}
    Mode = "${mode}"
    MaxSteps = 4`;

const dynamicCfg = (mode) => `SPECIFICATION Spec
CONSTANTS
    Mode = "${mode}"
    MaxSteps = 5`;

const compEdgeCfg = (mode) => `SPECIFICATION Spec
CONSTANTS
    Mode = "${mode}"
    MaxSteps = 4`;

const elemCfg = (mode) => `SPECIFICATION Spec
CONSTANTS
    Mode = "${mode}"
    MaxSteps = 4`;

const historyCfg = (mode, throttle, active, steps = 5) => `SPECIFICATION Spec
CONSTANTS
    Mode = "${mode}"
    MaxCount = 3
    MaxEntries = 3
    ThrottleMs = ${throttle}
    MaxSteps = ${steps}
    StartActive = ${active}`;
const historyProps = [
  "TypeOK",
  "StateMatchesCurrentEntry",
  "DeletedComputedNotResurrected",
  "AddedFunctionSurvivesTravel",
  "ComputedMatchesHistoryPosition",
  "RecordingConsistent",
  "ThrottleCoalescesWrites",
];
const historyChecks = [];
for (const [mode, thr, act, label] of [
  ["v610", 0, "TRUE", "v610"],
  ["v600", 0, "TRUE", "v600"],
  ["pr650a", 0, "TRUE", "pr650a"],
  ["v610", 100, "TRUE", "v610_throttle100"],
  ["v600", 100, "TRUE", "v600_throttle100"],
  ["pr650a", 100, "TRUE", "pr650a_throttle100"],
  ["v610", 0, "FALSE", "v610_inactive"],
  ["v600", 0, "FALSE", "v600_inactive"],
]) {
  for (const p of historyProps) historyChecks.push(["HistoryCore", label, historyCfg(mode, thr, act), "INVARIANT", p]);
}

const checks = [
  // Original 16 checks (main @ e857da1)
  ["StoreCore", "main_e857da1", storeBase, "INVARIANT", "TypeOK"],
  ["StoreCore", "main_e857da1", storeBase, "INVARIANT", "NoNotifyAfterUnsub"],
  ["StoreCore", "main_e857da1", storeBase, "INVARIANT", "CleanFlagsWhenIdle"],
  ["StoreCore", "main_e857da1", storeBase, "INVARIANT", "NoSpuriousEmptyBatchNotify"],
  ["StoreCore", "main_e857da1", storeBase, "INVARIANT", "NoNotifyOnThrowingBatch"],
  ["StoreCore", "main_e857da1", storeBase, "INVARIANT", "NoNotifyInsideBatch"],
  ["StoreCore", "main_e857da1", storeBase, "INVARIANT", "LatestStateWhenIdle"],
  ["StoreCore", "main_e857da1", storeBase, "PROPERTY", "EventuallyBatchCompletes"],
  ["ComputedCore", "main_e857da1", computedBase, "INVARIANT", "TypeOK"],
  ["ComputedCore", "main_e857da1", computedBase, "INVARIANT", "C1FreshOutsideBatch"],
  ["ComputedCore", "main_e857da1", computedBase, "INVARIANT", "C2FreshOutsideBatch"],
  ["ComputedCore", "main_e857da1", computedBase, "INVARIANT", "C1FreshMidBatch"],
  ["ComputedCore", "main_e857da1", computedBase, "INVARIANT", "BatchSnapshotFresh"],
  ["MultiStoreBatch", "main_e857da1", multiBase, "INVARIANT", "TypeOK"],
  ["MultiStoreBatch", "main_e857da1", multiBase, "INVARIANT", "NoStuckQuietFlag"],
  ["MultiStoreBatch", "main_e857da1", multiBase, "INVARIANT", "AllStoresNotifiedWhenIdle"],

  // NestedAndNotify (#70, #72, CE-12, PBT-2/#84/#105)
  ["NestedAndNotify", "pre_77", nestedCfg("pre_77"), "INVARIANT", "BatchCoalescesToSingleNotify"],
  ["NestedAndNotify", "pre_79", nestedCfg("pre_79"), "INVARIANT", "WholeStoreNotifiedOnNestedWrite"],
  ["NestedAndNotify", "main_e857da1", nestedCfg("main_e857da1"), "INVARIANT", "TypeOK"],
  ["NestedAndNotify", "main_e857da1", nestedCfg("main_e857da1"), "INVARIANT", "WholeStoreNotifiedOnNestedWrite"],
  ["NestedAndNotify", "main_e857da1", nestedCfg("main_e857da1"), "INVARIANT", "BatchCoalescesToSingleNotify"],
  ["NestedAndNotify", "main_e857da1", nestedCfg("main_e857da1"), "INVARIANT", "SetStateNotifiesAfterNestedWrite"],
  ["NestedAndNotify", "main_e857da1", nestedCfg("main_e857da1"), "INVARIANT", "AtMostOneNotifyPerWrite"],
  ["NestedAndNotify", "fixed", nestedCfg("fixed"), "INVARIANT", "WholeStoreNotifiedOnNestedWrite"],
  ["NestedAndNotify", "fixed", nestedCfg("fixed"), "INVARIANT", "BatchCoalescesToSingleNotify"],
  ["NestedAndNotify", "fixed", nestedCfg("fixed"), "INVARIANT", "SetStateNotifiesAfterNestedWrite"],
  ["NestedAndNotify", "fixed", nestedCfg("fixed"), "INVARIANT", "AtMostOneNotifyPerWrite"],

  // DynamicDeps (#95 items 1, 2, 3)
  ["DynamicDeps", "main_e857da1", dynamicCfg("main_e857da1"), "INVARIANT", "TypeOK"],
  ["DynamicDeps", "main_e857da1", dynamicCfg("main_e857da1"), "INVARIANT", "ConditionalDepNotifiesAfterBranchFlip"],
  ["DynamicDeps", "main_e857da1", dynamicCfg("main_e857da1"), "INVARIANT", "NewKeyNotifiesSubscriber"],
  ["DynamicDeps", "main_e857da1", dynamicCfg("main_e857da1"), "INVARIANT", "NoLeakedTrackingAfterThrow"],
  ["DynamicDeps", "hypothetical_fix_all_95", dynamicCfg("hypothetical_fix_all_95"), "INVARIANT", "ConditionalDepNotifiesAfterBranchFlip"],
  ["DynamicDeps", "hypothetical_fix_all_95", dynamicCfg("hypothetical_fix_all_95"), "INVARIANT", "NewKeyNotifiesSubscriber"],
  ["DynamicDeps", "hypothetical_fix_all_95", dynamicCfg("hypothetical_fix_all_95"), "INVARIANT", "NoLeakedTrackingAfterThrow"],

  // ComputedEdgeCases (#120 items 2 & 3, CE-13)
  ["ComputedEdgeCases", "main_e857da1", compEdgeCfg("main_e857da1"), "INVARIANT", "TypeOK"],
  ["ComputedEdgeCases", "main_e857da1", compEdgeCfg("main_e857da1"), "INVARIANT", "ArrayLengthComputedFresh"],
  ["ComputedEdgeCases", "main_e857da1", compEdgeCfg("main_e857da1"), "INVARIANT", "NestedComputedReplaceFresh"],
  ["ComputedEdgeCases", "main_e857da1", compEdgeCfg("main_e857da1"), "INVARIANT", "DeleteRefreshesComputed"],
  ["ComputedEdgeCases", "fixed_pr121", compEdgeCfg("fixed_pr121"), "INVARIANT", "ArrayLengthComputedFresh"],
  ["ComputedEdgeCases", "fixed_pr121", compEdgeCfg("fixed_pr121"), "INVARIANT", "NestedComputedReplaceFresh"],
  ["ComputedEdgeCases", "fixed_pr121", compEdgeCfg("fixed_pr121"), "INVARIANT", "DeleteRefreshesComputed"],
  ["ComputedEdgeCases", "fixed_all", compEdgeCfg("fixed_all"), "INVARIANT", "ArrayLengthComputedFresh"],
  ["ComputedEdgeCases", "fixed_all", compEdgeCfg("fixed_all"), "INVARIANT", "NestedComputedReplaceFresh"],
  ["ComputedEdgeCases", "fixed_all", compEdgeCfg("fixed_all"), "INVARIANT", "DeleteRefreshesComputed"],

  // ElementBinding (#105 / PR #108)
  ["ElementBinding", "main_e857da1", elemCfg("main_e857da1"), "INVARIANT", "TypeOK"],
  ["ElementBinding", "main_e857da1", elemCfg("main_e857da1"), "INVARIANT", "SingleInitialPaint"],
  ["ElementBinding", "main_e857da1", elemCfg("main_e857da1"), "INVARIANT", "NoStaleBranchPaints"],
  // Historical main @ a2af28f (before PR #108): 2 initial paints for 2 stores
  ["ElementBinding", "main_a2af28f", elemCfg("main_a2af28f"), "INVARIANT", "TypeOK"],
  ["ElementBinding", "main_a2af28f", elemCfg("main_a2af28f"), "INVARIANT", "SingleInitialPaint"],
  ["ElementBinding", "main_a2af28f", elemCfg("main_a2af28f"), "INVARIANT", "NoStaleBranchPaints"],
  ["ElementBinding", "fixed_pr108", elemCfg("fixed_pr108"), "INVARIANT", "SingleInitialPaint"],
  ["ElementBinding", "fixed_pr108", elemCfg("fixed_pr108"), "INVARIANT", "NoStaleBranchPaints"],

  // ---- main @ f4c60f9 (PR #107 merged) ----
  ["StoreCore", "main", storeMain, "INVARIANT", "TypeOK"],
  ["StoreCore", "main", storeMain, "INVARIANT", "NoNotifyAfterUnsub"],
  ["StoreCore", "main", storeMain, "INVARIANT", "CleanFlagsWhenIdle"],
  ["StoreCore", "main", storeMain, "INVARIANT", "NoSpuriousEmptyBatchNotify"],
  ["StoreCore", "main", storeMain, "INVARIANT", "NoNotifyOnThrowingBatch"],
  ["StoreCore", "main", storeMain, "INVARIANT", "NoNotifyInsideBatch"],
  ["StoreCore", "main", storeMain, "INVARIANT", "LatestStateWhenIdle"],
  ["StoreCore", "main", storeMain, "PROPERTY", "EventuallyBatchCompletes"],
  ["ComputedCore", "main", computedMain, "INVARIANT", "TypeOK"],
  ["ComputedCore", "main", computedMain, "INVARIANT", "C1FreshOutsideBatch"],
  ["ComputedCore", "main", computedMain, "INVARIANT", "C2FreshOutsideBatch"],
  ["ComputedCore", "main", computedMain, "INVARIANT", "C1FreshMidBatch"],
  ["ComputedCore", "main", computedMain, "INVARIANT", "BatchSnapshotFresh"],
  ["MultiStoreBatch", "main", multiMain, "INVARIANT", "TypeOK"],
  ["MultiStoreBatch", "main", multiMain, "INVARIANT", "NoStuckQuietFlag"],
  ["MultiStoreBatch", "main", multiMain, "INVARIANT", "AllStoresNotifiedWhenIdle"],
  ["MultiStoreBatch", "main", multiMain, "INVARIANT", "NoLeakedCrossStoreBatch"],
  ["MultiStoreBatch", "fixed", multiBaseFor("fixed"), "INVARIANT", "TypeOK"],
  ["MultiStoreBatch", "fixed", multiBaseFor("fixed"), "INVARIANT", "NoStuckQuietFlag"],
  ["MultiStoreBatch", "fixed", multiBaseFor("fixed"), "INVARIANT", "AllStoresNotifiedWhenIdle"],
  ["MultiStoreBatch", "fixed", multiBaseFor("fixed"), "INVARIANT", "NoLeakedCrossStoreBatch"],
  // Historical main @ 7c170c466 (jods@5.0.1, before PR #559 FV-500-1 fix)
  ["MultiStoreBatch", "main_7c170c46", multiBaseFor("main_7c170c46"), "INVARIANT", "TypeOK"],
  ["MultiStoreBatch", "main_7c170c46", multiBaseFor("main_7c170c46"), "INVARIANT", "NoStuckQuietFlag"],
  ["MultiStoreBatch", "main_7c170c46", multiBaseFor("main_7c170c46"), "INVARIANT", "AllStoresNotifiedWhenIdle"],
  ["MultiStoreBatch", "main_7c170c46", multiBaseFor("main_7c170c46"), "INVARIANT", "NoLeakedCrossStoreBatch"],
  ["NestedAndNotify", "main", nestedCfg("main"), "INVARIANT", "TypeOK"],
  ["NestedAndNotify", "main", nestedCfg("main"), "INVARIANT", "WholeStoreNotifiedOnNestedWrite"],
  ["NestedAndNotify", "main", nestedCfg("main"), "INVARIANT", "BatchCoalescesToSingleNotify"],
  ["NestedAndNotify", "main", nestedCfg("main"), "INVARIANT", "SetStateNotifiesAfterNestedWrite"],
  ["NestedAndNotify", "main", nestedCfg("main"), "INVARIANT", "AtMostOneNotifyPerWrite"],
  ["DynamicDeps", "main", dynamicCfg("main"), "INVARIANT", "TypeOK"],
  ["DynamicDeps", "main", dynamicCfg("main"), "INVARIANT", "ConditionalDepNotifiesAfterBranchFlip"],
  ["DynamicDeps", "main", dynamicCfg("main"), "INVARIANT", "NewKeyNotifiesSubscriber"],
  ["DynamicDeps", "main", dynamicCfg("main"), "INVARIANT", "NoLeakedTrackingAfterThrow"],
  ["ComputedEdgeCases", "main", compEdgeCfg("main"), "INVARIANT", "TypeOK"],
  ["ComputedEdgeCases", "main", compEdgeCfg("main"), "INVARIANT", "ArrayLengthComputedFresh"],
  ["ComputedEdgeCases", "main", compEdgeCfg("main"), "INVARIANT", "NestedComputedReplaceFresh"],
  ["ComputedEdgeCases", "main", compEdgeCfg("main"), "INVARIANT", "DeleteRefreshesComputed"],
  // ---- historical main @ 40597ec (before the #94-#101 performance stack), kept for comparison ----
  // ---- historical main @ 9ebb8751 (jods@4.10.0, before 5.0.0 CE-6 fix), kept for comparison ----
  ["StoreCore", "main_9ebb8751", storeBaseFor("main_9ebb8751"), "INVARIANT", "TypeOK"],
  ["StoreCore", "main_9ebb8751", storeBaseFor("main_9ebb8751"), "INVARIANT", "NoSpuriousEmptyBatchNotify"],
  // ---- historical main @ 97921d84 (jods@3.4.0, before CE-1 / CE-8 / BUG-95-2 fixes), kept for comparison ----
  ["StoreCore", "main_97921d84", storeBaseFor("main_97921d84"), "INVARIANT", "TypeOK"],
  ["StoreCore", "main_97921d84", storeBaseFor("main_97921d84"), "INVARIANT", "NoNotifyInsideBatch"],
  ["StoreCore", "main_97921d84", storeBaseFor("main_97921d84"), "INVARIANT", "NoSpuriousEmptyBatchNotify"],
  ["MultiStoreBatch", "main_97921d84", multiBaseFor("main_97921d84"), "INVARIANT", "TypeOK"],
  ["MultiStoreBatch", "main_97921d84", multiBaseFor("main_97921d84"), "INVARIANT", "NoStuckQuietFlag"],
  ["MultiStoreBatch", "main_97921d84", multiBaseFor("main_97921d84"), "INVARIANT", "AllStoresNotifiedWhenIdle"],
  ["DynamicDeps", "main_97921d84", dynamicCfg("main_97921d84"), "INVARIANT", "TypeOK"],
  ["DynamicDeps", "main_97921d84", dynamicCfg("main_97921d84"), "INVARIANT", "NewKeyNotifiesSubscriber"],
  ["StoreCore", "main_40597ec", storeBaseFor("main_40597ec"), "INVARIANT", "TypeOK"],
  ["StoreCore", "main_40597ec", storeBaseFor("main_40597ec"), "INVARIANT", "NoNotifyAfterUnsub"],
  ["StoreCore", "main_40597ec", storeBaseFor("main_40597ec"), "INVARIANT", "CleanFlagsWhenIdle"],
  ["StoreCore", "main_40597ec", storeBaseFor("main_40597ec"), "INVARIANT", "NoSpuriousEmptyBatchNotify"],
  ["StoreCore", "main_40597ec", storeBaseFor("main_40597ec"), "INVARIANT", "NoNotifyOnThrowingBatch"],
  ["StoreCore", "main_40597ec", storeBaseFor("main_40597ec"), "INVARIANT", "NoNotifyInsideBatch"],
  ["StoreCore", "main_40597ec", storeBaseFor("main_40597ec"), "INVARIANT", "LatestStateWhenIdle"],
  ["StoreCore", "main_40597ec", storeBaseFor("main_40597ec"), "PROPERTY", "EventuallyBatchCompletes"],
  ["MultiStoreBatch", "main_40597ec", multiBaseFor("main_40597ec"), "INVARIANT", "TypeOK"],
  ["MultiStoreBatch", "main_40597ec", multiBaseFor("main_40597ec"), "INVARIANT", "NoStuckQuietFlag"],
  ["MultiStoreBatch", "main_40597ec", multiBaseFor("main_40597ec"), "INVARIANT", "AllStoresNotifiedWhenIdle"],
  // ---- historical main @ f4c60f9 (before PR #121), kept for comparison ----
  ["ComputedEdgeCases", "main_f4c60f9", compEdgeCfg("main_f4c60f9"), "INVARIANT", "TypeOK"],
  ["ComputedEdgeCases", "main_f4c60f9", compEdgeCfg("main_f4c60f9"), "INVARIANT", "ArrayLengthComputedFresh"],
  ["ComputedEdgeCases", "main_f4c60f9", compEdgeCfg("main_f4c60f9"), "INVARIANT", "NestedComputedReplaceFresh"],
  ["ComputedEdgeCases", "main_f4c60f9", compEdgeCfg("main_f4c60f9"), "INVARIANT", "DeleteRefreshesComputed"],
  ["ElementBinding", "main", elemCfg("main"), "INVARIANT", "TypeOK"],
  ["ElementBinding", "main", elemCfg("main"), "INVARIANT", "SingleInitialPaint"],
  ["ElementBinding", "main", elemCfg("main"), "INVARIANT", "NoStaleBranchPaints"],
  ...historyChecks,
];

const tlcChecks = checks.map(([s, m, c, k, p]) => runTlcCheck(s, m, c, k, p));

const tlcPayload = {
  commit: COMMIT,
  timestamp: new Date().toISOString(),
  specHashes,
  checks: tlcChecks,
};
writeFileSync(resultsFile("tlc-results.json"), JSON.stringify(tlcPayload, null, 2));
console.log("=== PINNED SPEC SHA-256 HASHES ===");
for (const [k, v] of Object.entries(specHashes)) {
  console.log(`  ${k}: ${v.slice(0, 16)}...`);
}
console.log(`=== PINNED TLC CHECKS (${tlcChecks.length} total) ===`);
for (const c of tlcChecks) {
  console.log(`  [${c.passed ? "PASS" : "FAIL"}] ${c.spec}[${c.mode}].${c.property} (gen=${c.statesGenerated}, distinct=${c.distinctStates})`);
}

const tlcErrors = tlcChecks.filter((c) => !c.passed && !c.error);
if (tlcErrors.length > 0) {
  console.error("run-all error: " + tlcErrors.length + " TLC check(s) failed to run or errored without a counterexample.");
  process.exitCode = 1;
}
