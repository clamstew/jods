# Jods Formal Verification (`formal/`)

Formal TLA+ specifications, TLC model checking, TLC trace validation against real JavaScript execution, `fast-check` property-based tests, and bug coverage mapping for `clamstew/jods`.

- **Repository:** `clamstew/jods` (default branch `main`)
- **Pinned Commit SHA:** `fc01b76f7a5242e782066f299f113bd97dd44bf7` (`fc01b76f`, `jods@3.1.0`, Release PR #191 on 2026-12-20, bundling PR #190 `JodsElement.define(tag)`, PR #198/#196 `jods/history` nested/array mutations fix for `HIST-10`, and PR #199/#197 `onUpdate`/`subscribe` top-level `computed()` snapshot evaluation fix for `CE-5`; previous pin `a8e0affb`). Previous baselines `7ba791bd`, `25abae0f`, `a2af28f`, and `40597ec`. JavaScript checkers (trace validation, property tests, reproductions) run against the build of this commit.
- **TLC mode `main`:** encodes the behaviour of `main` @ `fc01b76f` (`jods@3.1.0`), including PR #199 top-level `computed()` subscriber snapshots, PR #198 nested/array history recording, PR #170 `jods/batch` split, PR #116 `throttleMs` coalescing in `HistoryCore`, per-store batch scoping from PR #97, and the batch dependency filter. Historical modes `main_25abae0f` (`HistoryCore` pre-#116 unthrottled mode), `main_40597ec` (`StoreCore`, `MultiStoreBatch` and `HistoryCore`), `main_f4c60f9` (`ComputedEdgeCases` only), `main_a2af28f` (`ElementBinding` only), and `main_e857da1` are kept for comparison. See `Checker Results at fc01b76f` below.
- **TLC Version:** `TLC2 2026.12.16` (`tla2tools.jar`)
- **Coverage maps:** [COVERAGE.md](./COVERAGE.md), [coverage.json](./coverage.json), [BUG_COVERAGE.md](./BUG_COVERAGE.md), [BUG_COVERAGE.json](./BUG_COVERAGE.json)

## Spec kinds

> **`ElementBinding.tla`, `ComputedEdgeCases.tla`, and the mode-toggled parts of `DynamicDeps.tla` (the `CE-9` leak and `BUG-95-2` new-key outcomes) are regression sketches (mode-toggled abstractions, not mechanistic models of `src/`).** They capture known regressions and contracts concisely by switching outcomes on a `Mode` constant (for example `IF Mode \in {"main_e857da1", "main_a2af28f"}`), rather than modelling the algorithms in `src/` step by step. A PASS or FAIL from them records the expected outcome for that mode; it is not an independent mechanistic verification of `src/`. They will be deepened into mechanistic models in follow-up PRs. `StoreCore`, `ComputedCore`, `MultiStoreBatch` and `HistoryCore` are mechanistic models; `NestedAndNotify` is semi-mechanistic.

## Prerequisites

- Node.js and pnpm (the repository declares `pnpm@10.11.0`).
- Java 17 or newer on `PATH` (or set `JAVA=/path/to/java`). Only TLC needs Java; the JavaScript checkers do not. The recorded results used OpenJDK 21.
- `tla2tools.jar` from the TLA+ tools releases: https://github.com/tlaplus/tlaplus/releases . The recorded results used `TLC2 2026.12.16` (SHA-256 `b6cd3c359d6b9f5ee8af6699fb8e0e87606cbbff644954fbe79fd8f4b68da6f7`). Put the jar at `formal/tools/tla2tools.jar` or set `TLA2TOOLS_JAR=/path/to/tla2tools.jar`. The jar is not committed.

## Setup (pnpm)

```bash
# Build the pinned Jods sources (pnpm, not npm)
git clone https://github.com/clamstew/jods.git
cd jods
git fetch origin
git checkout --detach fc01b76f7a5242e782066f299f113bd97dd44bf7
pnpm install
pnpm build

# Install checker dependencies (fast-check) inside the formal/ folder.
# No lockfile is committed; fast-check 3.23.2 was used for the recorded results.
cd formal
pnpm install
```

The checkers import `<repo>/dist/index.js`, `<repo>/dist/history.js`, and `<repo>/dist/batch.js`, where `<repo>` is the parent of `formal/` (the repository root when `formal/` is committed in `clamstew/jods`). Set `JODS_REPO_ROOT=/path/to/jods` to check a different built checkout. Set `TLA2TOOLS_JAR=/path/to/tla2tools.jar` if the jar is not at `formal/tools/tla2tools.jar`.

## How to Run

Run these from `formal/`. `pnpm trace`, `pnpm pbt`, `pnpm repro` and `pnpm repro:history` need a built `dist/`; `pnpm tlc` / `pnpm all` only run TLC and do not need `dist/`.

```bash
# All 139 TLC checks across 8 specs -> results/tlc-results.json (about 2 minutes)
pnpm tlc        # same as: pnpm all

# TLC trace validation against dist/ -> results/trace-validation.json
pnpm trace

# Standalone JS bug reproductions -> results/repro-bugs.json
pnpm repro

# History reproductions (HIST-1..HIST-11 + 2 controls) -> results/repro-history.json
pnpm repro:history

# fast-check property tests -> results/property-tests.json
pnpm pbt

# A single TLC run by hand (each .cfg is set to Mode = `main` where the spec has modes)
cd tla
java -XX:+UseParallelGC -cp ../tools/tla2tools.jar tlc2.TLC -deadlock -cleanup -config HistoryCore.cfg HistoryCore.tla
# One invariant in a chosen mode:
printf 'SPECIFICATION Spec\nCONSTANTS\n    Mode = \"fixed\"\n    MaxCount = 3\n    MaxEntries = 3\n    ThrottleMs = 0\n    MaxSteps = 6\n    StartActive = TRUE\nINVARIANT ComputedMatchesHistoryPosition\n' > /tmp/hc.cfg
java -cp ../tools/tla2tools.jar tlc2.TLC -deadlock -cleanup -config /tmp/hc.cfg HistoryCore.tla
```

Local runs write their JSON outputs to `formal/results/`, which is gitignored (together with `formal/tools/`, `formal/tla/states/` and `formal/node_modules/`; see `formal/.gitignore`), so a run does not dirty `git status`. `results/` is created automatically if it does not exist. The pinned `7ba791bd` (`jods@2.4.0`) TLC state counts and summary tables are kept in this README and in `BUG_COVERAGE.md` (with historical `25abae0f` / `main_25abae0f_throttle100` rows retained for comparison). Checkers exit 0 even when a reproduction reproduces or a property fails: read the printed summary. In TLC output, FAIL means the invariant has a counterexample, which is expected for bug-tracking invariants (see BUG_COVERAGE.md).

A trace counts as admitted only if TLC computed at least one initial state, explored at least one distinct state per recorded observation, and reached `pc = Len(Trace)` (checked with the `TraceComplete` invariant). A run that explores no states, for example because the trace initial observation does not match the model `Init`, is reported as DIVERGED, not admitted. Each `results/trace-validation.json` entry records `initialStates`, `distinctStates`, `traceLength` and `reachedEnd`.

## Modes

- `main`: behaviour of `main` @ `a8e0affb` (`jods@3.0.0`), including PR #170 `jods/batch` split and PR #116 `throttleMs` coalescing in `HistoryCore`.
- `main_25abae0f`: `HistoryCore` only; behaviour of `main` @ `25abae0f` before PR #116 (unthrottled / `throttleMs` ignored), kept for comparison (used as `main_25abae0f_throttle100` with `ThrottleMs = 100`).
- `main_a2af28f`: `ElementBinding` only; behaviour of `main` @ `a2af28f` before PR #108 (two initial paints for two stores), kept for comparison.
- `main_40597ec`: `StoreCore`, `MultiStoreBatch` and `HistoryCore` only; behaviour of `main` @ `40597ec` before the #94-#101 stack, kept for comparison.
- `main_f4c60f9`: `ComputedEdgeCases` only; behaviour of `main` @ `f4c60f9` before PR #121, kept for comparison.
- `main_e857da1`: earlier baseline behaviour, kept so previous results can be reproduced.
- `fixed`, `fixed_pr107`, `fixed_pr108`, `fixed_pr121`, `fixed_all`, `pre_77`, `pre_79`: proposed fixes / historical versions.

## TLC Results (139 checks, 87 pass, 52 fail)

FAIL means the invariant is violated, which for bug-tracking invariants is the expected counterexample; see BUG_COVERAGE.md for interpretation. State counts can vary slightly between runs when TLC stops at the first violation.

| Spec | Mode | Property | Result | States (generated / distinct) |
|---|---|---|---|---|
| `StoreCore` | `main_e857da1` | `TypeOK` | **PASS** | 72769 / 29008 |
| `StoreCore` | `main_e857da1` | `NoNotifyAfterUnsub` | **PASS** | 72769 / 29008 |
| `StoreCore` | `main_e857da1` | `CleanFlagsWhenIdle` | **FAIL** | 76 / 67 |
| `StoreCore` | `main_e857da1` | `NoSpuriousEmptyBatchNotify` | **FAIL** | 1464 / 1240 |
| `StoreCore` | `main_e857da1` | `NoNotifyOnThrowingBatch` | **FAIL** | 1481 / 1236 |
| `StoreCore` | `main_e857da1` | `NoNotifyInsideBatch` | **FAIL** | 1452 / 1212 |
| `StoreCore` | `main_e857da1` | `LatestStateWhenIdle` | **FAIL** | 62 / 53 |
| `StoreCore` | `main_e857da1` | `EventuallyBatchCompletes` | **PASS** | 72769 / 29008 |
| `ComputedCore` | `main_e857da1` | `TypeOK` | **PASS** | 3026 / 1419 |
| `ComputedCore` | `main_e857da1` | `C1FreshOutsideBatch` | **PASS** | 3026 / 1419 |
| `ComputedCore` | `main_e857da1` | `C2FreshOutsideBatch` | **FAIL** | 536 / 314 |
| `ComputedCore` | `main_e857da1` | `C1FreshMidBatch` | **FAIL** | 315 / 192 |
| `ComputedCore` | `main_e857da1` | `BatchSnapshotFresh` | **FAIL** | 596 / 342 |
| `MultiStoreBatch` | `main_e857da1` | `TypeOK` | **PASS** | 593 / 295 |
| `MultiStoreBatch` | `main_e857da1` | `NoStuckQuietFlag` | **FAIL** | 518 / 277 |
| `MultiStoreBatch` | `main_e857da1` | `AllStoresNotifiedWhenIdle` | **FAIL** | 247 / 145 |
| `NestedAndNotify` | `pre_77` | `BatchCoalescesToSingleNotify` | **FAIL** | 932 / 403 |
| `NestedAndNotify` | `pre_79` | `WholeStoreNotifiedOnNestedWrite` | **FAIL** | 25 / 20 |
| `NestedAndNotify` | `main_e857da1` | `TypeOK` | **PASS** | 947 / 466 |
| `NestedAndNotify` | `main_e857da1` | `WholeStoreNotifiedOnNestedWrite` | **PASS** | 947 / 466 |
| `NestedAndNotify` | `main_e857da1` | `BatchCoalescesToSingleNotify` | **PASS** | 947 / 466 |
| `NestedAndNotify` | `main_e857da1` | `SetStateNotifiesAfterNestedWrite` | **FAIL** | 55 / 48 |
| `NestedAndNotify` | `main_e857da1` | `AtMostOneNotifyPerWrite` | **FAIL** | 2 / 2 |
| `NestedAndNotify` | `fixed` | `WholeStoreNotifiedOnNestedWrite` | **PASS** | 632 / 285 |
| `NestedAndNotify` | `fixed` | `BatchCoalescesToSingleNotify` | **PASS** | 632 / 285 |
| `NestedAndNotify` | `fixed` | `SetStateNotifiesAfterNestedWrite` | **PASS** | 632 / 285 |
| `NestedAndNotify` | `fixed` | `AtMostOneNotifyPerWrite` | **PASS** | 632 / 285 |
| `DynamicDeps` | `main_e857da1` | `TypeOK` | **PASS** | 554 / 204 |
| `DynamicDeps` | `main_e857da1` | `ConditionalDepNotifiesAfterBranchFlip` | **FAIL** | 407 / 170 |
| `DynamicDeps` | `main_e857da1` | `NewKeyNotifiesSubscriber` | **FAIL** | 75 / 56 |
| `DynamicDeps` | `main_e857da1` | `NoLeakedTrackingAfterThrow` | **FAIL** | 105 / 49 |
| `DynamicDeps` | `hypothetical_fix_all_95` | `ConditionalDepNotifiesAfterBranchFlip` | **PASS** | 229 / 64 |
| `DynamicDeps` | `hypothetical_fix_all_95` | `NewKeyNotifiesSubscriber` | **PASS** | 229 / 64 |
| `DynamicDeps` | `hypothetical_fix_all_95` | `NoLeakedTrackingAfterThrow` | **PASS** | 229 / 64 |
| `ComputedEdgeCases` | `main_e857da1` | `TypeOK` | **PASS** | 228 / 109 |
| `ComputedEdgeCases` | `main_e857da1` | `ArrayLengthComputedFresh` | **FAIL** | 64 / 52 |
| `ComputedEdgeCases` | `main_e857da1` | `NestedComputedReplaceFresh` | **FAIL** | 24 / 23 |
| `ComputedEdgeCases` | `main_e857da1` | `DeleteRefreshesComputed` | **FAIL** | 150 / 91 |
| `ComputedEdgeCases` | `fixed_pr121` | `ArrayLengthComputedFresh` | **PASS** | 243 / 124 |
| `ComputedEdgeCases` | `fixed_pr121` | `NestedComputedReplaceFresh` | **FAIL** | 156 / 97 |
| `ComputedEdgeCases` | `fixed_pr121` | `DeleteRefreshesComputed` | **FAIL** | 139 / 88 |
| `ComputedEdgeCases` | `fixed_all` | `ArrayLengthComputedFresh` | **PASS** | 228 / 109 |
| `ComputedEdgeCases` | `fixed_all` | `NestedComputedReplaceFresh` | **PASS** | 228 / 109 |
| `ComputedEdgeCases` | `fixed_all` | `DeleteRefreshesComputed` | **PASS** | 228 / 109 |
| `ElementBinding` | `main_e857da1` | `TypeOK` | **PASS** | 11 / 10 |
| `ElementBinding` | `main_e857da1` | `SingleInitialPaint` | **FAIL** | 2 / 2 |
| `ElementBinding` | `main_e857da1` | `NoStaleBranchPaints` | **FAIL** | 10 / 10 |
| `ElementBinding` | `fixed_pr108` | `SingleInitialPaint` | **PASS** | 11 / 11 |
| `ElementBinding` | `fixed_pr108` | `NoStaleBranchPaints` | **PASS** | 11 / 11 |
| `StoreCore` | `main` | `TypeOK` | **PASS** | 56865 / 20617 |
| `StoreCore` | `main` | `NoNotifyAfterUnsub` | **PASS** | 56865 / 20617 |
| `StoreCore` | `main` | `CleanFlagsWhenIdle` | **PASS** | 56865 / 20617 |
| `StoreCore` | `main` | `NoSpuriousEmptyBatchNotify` | **FAIL** | 1818 / 1237 |
| `StoreCore` | `main` | `NoNotifyOnThrowingBatch` | **FAIL** | 1811 / 1260 |
| `StoreCore` | `main` | `NoNotifyInsideBatch` | **FAIL** | 1556 / 1067 |
| `StoreCore` | `main` | `LatestStateWhenIdle` | **PASS** | 56865 / 20617 |
| `StoreCore` | `main` | `EventuallyBatchCompletes` | **PASS** | 56865 / 20617 |
| `ComputedCore` | `main` | `TypeOK` | **PASS** | 2311 / 930 |
| `ComputedCore` | `main` | `C1FreshOutsideBatch` | **PASS** | 2311 / 930 |
| `ComputedCore` | `main` | `C2FreshOutsideBatch` | **PASS** | 2311 / 930 |
| `ComputedCore` | `main` | `C1FreshMidBatch` | **PASS** | 2311 / 930 |
| `ComputedCore` | `main` | `BatchSnapshotFresh` | **PASS** | 2311 / 930 |
| `MultiStoreBatch` | `main` | `TypeOK` | **PASS** | 399 / 199 |
| `MultiStoreBatch` | `main` | `NoStuckQuietFlag` | **FAIL** | 326 / 171 |
| `MultiStoreBatch` | `main` | `AllStoresNotifiedWhenIdle` | **FAIL** | 399 / 199 |
| `NestedAndNotify` | `main` | `TypeOK` | **PASS** | 632 / 285 |
| `NestedAndNotify` | `main` | `WholeStoreNotifiedOnNestedWrite` | **PASS** | 632 / 285 |
| `NestedAndNotify` | `main` | `BatchCoalescesToSingleNotify` | **PASS** | 632 / 285 |
| `NestedAndNotify` | `main` | `SetStateNotifiesAfterNestedWrite` | **PASS** | 632 / 285 |
| `NestedAndNotify` | `main` | `AtMostOneNotifyPerWrite` | **PASS** | 632 / 285 |
| `DynamicDeps` | `main` | `TypeOK` | **PASS** | 253 / 76 |
| `DynamicDeps` | `main` | `ConditionalDepNotifiesAfterBranchFlip` | **PASS** | 253 / 76 |
| `DynamicDeps` | `main` | `NewKeyNotifiesSubscriber` | **FAIL** | 96 / 43 |
| `DynamicDeps` | `main` | `NoLeakedTrackingAfterThrow` | **PASS** | 253 / 76 |
| `ComputedEdgeCases` | `main` | `TypeOK` | **PASS** | 228 / 109 |
| `ComputedEdgeCases` | `main` | `ArrayLengthComputedFresh` | **PASS** | 228 / 109 |
| `ComputedEdgeCases` | `main` | `NestedComputedReplaceFresh` | **PASS** | 228 / 109 |
| `ComputedEdgeCases` | `main` | `DeleteRefreshesComputed` | **PASS** | 228 / 109 |
| `StoreCore` | `main_40597ec` | `TypeOK` | **PASS** | 56507 / 20260 |
| `StoreCore` | `main_40597ec` | `NoNotifyAfterUnsub` | **PASS** | 56507 / 20260 |
| `StoreCore` | `main_40597ec` | `CleanFlagsWhenIdle` | **PASS** | 56507 / 20260 |
| `StoreCore` | `main_40597ec` | `NoSpuriousEmptyBatchNotify` | **FAIL** | 1646 / 1142 |
| `StoreCore` | `main_40597ec` | `NoNotifyOnThrowingBatch` | **FAIL** | 1576 / 1089 |
| `StoreCore` | `main_40597ec` | `NoNotifyInsideBatch` | **FAIL** | 1549 / 1070 |
| `StoreCore` | `main_40597ec` | `LatestStateWhenIdle` | **PASS** | 56507 / 20260 |
| `StoreCore` | `main_40597ec` | `EventuallyBatchCompletes` | **PASS** | 56507 / 20260 |
| `MultiStoreBatch` | `main_40597ec` | `TypeOK` | **PASS** | 549 / 261 |
| `MultiStoreBatch` | `main_40597ec` | `NoStuckQuietFlag` | **FAIL** | 381 / 197 |
| `MultiStoreBatch` | `main_40597ec` | `AllStoresNotifiedWhenIdle` | **FAIL** | 548 / 261 |
| `ComputedEdgeCases` | `main_f4c60f9` | `TypeOK` | **PASS** | 243 / 124 |
| `ComputedEdgeCases` | `main_f4c60f9` | `ArrayLengthComputedFresh` | **FAIL** | 69 / 56 |
| `ComputedEdgeCases` | `main_f4c60f9` | `NestedComputedReplaceFresh` | **FAIL** | 24 / 23 |
| `ComputedEdgeCases` | `main_f4c60f9` | `DeleteRefreshesComputed` | **PASS** | 243 / 124 |
| `ElementBinding` | `main` | `TypeOK` | **PASS** | 11 / 11 |
| `ElementBinding` | `main` | `SingleInitialPaint` | **PASS** | 11 / 11 |
| `ElementBinding` | `main` | `NoStaleBranchPaints` | **PASS** | 11 / 11 |
| `ElementBinding` | `main_a2af28f` | `TypeOK` | **PASS** | 11 / 11 |
| `ElementBinding` | `main_a2af28f` | `SingleInitialPaint` | **FAIL** | 2 / 2 |
| `ElementBinding` | `main_a2af28f` | `NoStaleBranchPaints` | **PASS** | 11 / 11 |
| `HistoryCore` | `main` | `TypeOK` | **PASS** | 763373 / 408008 |
| `HistoryCore` | `main` | `StateMatchesCurrentEntry` | **FAIL** | 1084 / 779 |
| `HistoryCore` | `main` | `ComputedMatchesHistoryPosition` | **FAIL** | 518 / 387 |
| `HistoryCore` | `main` | `RecordingConsistent` | **FAIL** | 892 / 677 |
| `HistoryCore` | `main` | `ThrottleCoalescesWrites` | **PASS** | 763373 / 408008 |
| `HistoryCore` | `main_40597ec` | `TypeOK` | **PASS** | 2651245 / 1895259 |
| `HistoryCore` | `main_40597ec` | `StateMatchesCurrentEntry` | **FAIL** | 1181 / 1111 |
| `HistoryCore` | `main_40597ec` | `ComputedMatchesHistoryPosition` | **FAIL** | 312 / 301 |
| `HistoryCore` | `main_40597ec` | `RecordingConsistent` | **FAIL** | 812 / 762 |
| `HistoryCore` | `main_40597ec` | `ThrottleCoalescesWrites` | **PASS** | 2651245 / 1895259 |
| `HistoryCore` | `main_throttle100` | `TypeOK` | **PASS** | 352256 / 139237 |
| `HistoryCore` | `main_throttle100` | `StateMatchesCurrentEntry` | **FAIL** | 628 / 495 |
| `HistoryCore` | `main_throttle100` | `ComputedMatchesHistoryPosition` | **FAIL** | 485 / 389 |
| `HistoryCore` | `main_throttle100` | `RecordingConsistent` | **PASS** | 352256 / 139237 |
| `HistoryCore` | `main_throttle100` | `ThrottleCoalescesWrites` | **PASS** | 352256 / 139237 |
| `HistoryCore` | `main_25abae0f_throttle100` | `TypeOK` | **PASS** | 1012871 / 511467 |
| `HistoryCore` | `main_25abae0f_throttle100` | `StateMatchesCurrentEntry` | **FAIL** | 628 / 495 |
| `HistoryCore` | `main_25abae0f_throttle100` | `ComputedMatchesHistoryPosition` | **FAIL** | 485 / 389 |
| `HistoryCore` | `main_25abae0f_throttle100` | `RecordingConsistent` | **PASS** | 1012871 / 511467 |
| `HistoryCore` | `main_25abae0f_throttle100` | `ThrottleCoalescesWrites` | **FAIL** | 2 / 2 |
| `HistoryCore` | `main_inactive` | `TypeOK` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `main_inactive` | `StateMatchesCurrentEntry` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `main_inactive` | `ComputedMatchesHistoryPosition` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `main_inactive` | `RecordingConsistent` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `main_inactive` | `ThrottleCoalescesWrites` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `fixed` | `TypeOK` | **PASS** | 687403 / 338918 |
| `HistoryCore` | `fixed` | `StateMatchesCurrentEntry` | **FAIL** | 763 / 551 |
| `HistoryCore` | `fixed` | `ComputedMatchesHistoryPosition` | **PASS** | 687403 / 338918 |
| `HistoryCore` | `fixed` | `RecordingConsistent` | **FAIL** | 767 / 555 |
| `HistoryCore` | `fixed` | `ThrottleCoalescesWrites` | **PASS** | 687403 / 338918 |
| `HistoryCore` | `fixed_throttle100` | `TypeOK` | **PASS** | 291642 / 113406 |
| `HistoryCore` | `fixed_throttle100` | `StateMatchesCurrentEntry` | **FAIL** | 8866 / 4552 |
| `HistoryCore` | `fixed_throttle100` | `ComputedMatchesHistoryPosition` | **PASS** | 291642 / 113406 |
| `HistoryCore` | `fixed_throttle100` | `RecordingConsistent` | **PASS** | 291642 / 113406 |
| `HistoryCore` | `fixed_throttle100` | `ThrottleCoalescesWrites` | **PASS** | 291642 / 113406 |
| `HistoryCore` | `fixed_inactive` | `TypeOK` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `fixed_inactive` | `StateMatchesCurrentEntry` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `fixed_inactive` | `ComputedMatchesHistoryPosition` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `fixed_inactive` | `RecordingConsistent` | **PASS** | 43450 / 16818 |
| `HistoryCore` | `fixed_inactive` | `ThrottleCoalescesWrites` | **PASS** | 43450 / 16818 |

## Pinned Specification Hashes (SHA-256)

| File | SHA-256 |
|---|---|
| `tla/StoreCore.tla` | `8d1152dcd6f19bbb267ee6315fc56ffc7136b0492f3e79f0cb5cc8a6581fdf18` |
| `tla/StoreCore.cfg` | `b2d9eaa71bceb3f29d6d2c5b8aa618832b120f4f835d94af479029e98ecf64ae` |
| `tla/ComputedCore.tla` | `73b1e801040223872dc1786ca08f0b0f22c853cbe0974d0496cef358546e5a9d` |
| `tla/ComputedCore.cfg` | `c88502604682bbd06abfb5bf9a65b92795052c5a69506d32d67805ec6755de55` |
| `tla/MultiStoreBatch.tla` | `98eb6d01e3b31807ccb91801c8b01b30835641e26fdb78a4f0231e6daeb66795` |
| `tla/MultiStoreBatch.cfg` | `6df4cdfba4b6b31d1fae429e8fdb62fb1f31da0358a9e944d4a6345403f0a7e2` |
| `tla/NestedAndNotify.tla` | `3169bf0430045d58d4e660ce39821fba9ae6daecd9b55083ba8a962ac374be11` |
| `tla/NestedAndNotify.cfg` | `5494416e7602eaf08655bde43864bf2efa2a47956dbbd0f03474bfb1e0956990` |
| `tla/DynamicDeps.tla` | `977812c8d231bf8755fb89dffd0b107a000b62a4ccd16e228a841009768df193` |
| `tla/DynamicDeps.cfg` | `43758d4f03713425f32a475595d0605253a822a1e5be603abed50209221dbb3c` |
| `tla/ComputedEdgeCases.tla` | `ef599c38dce6e1e501d1bc4dfcb6bf3d37fe8985b6586fdcf94aab03c8573af6` |
| `tla/ComputedEdgeCases.cfg` | `ea2435899a5870e6311d2f3ea55a5e271d7c64891279d21b654e6e8198bde5d1` |
| `tla/ElementBinding.tla` | `bc022dae4478cfbfc546f4f5402b18f48c03b7a304ca5220dba9db16ebc8531d` |
| `tla/ElementBinding.cfg` | `ea2435899a5870e6311d2f3ea55a5e271d7c64891279d21b654e6e8198bde5d1` |
| `tla/StoreCoreTrace.tla` | `858b9e9559da9c544a856eb6d3bf288cabb08c0c56fd28d0772154535c79fcfe` |
| `tla/ComputedCoreTrace.tla` | `2cd0f491f81c8ee0dea83ac717f93e1fc5d3878692af41c7d10c6daba775cf7e` |
| `tla/MultiStoreBatchTrace.tla` | `417b0dd6491e95d6663227206f85e4b9f0341c6b752079d8d50caff0f103f25c` |
| `tla/HistoryCore.tla` | `2f6dbcadf5aa86d8bdb95ec8650963467127aa1bd9845eb36b6b8da0cf455c33` |
| `tla/HistoryCore.cfg` | `51e4b37d6f96679758b5cbcddae5b011140a5a4d8c38fe8873e634756a961e0a` |
| `tla/HistoryCoreTrace.tla` | `1488bc8e253e18101b4255bbff0969566a1da67fd9409a58dec395b5cbab33ba` |

## Checker Results at fc01b76f (`jods@3.1.0`)

Comparison with the previous pin, `a8e0affb` (`jods@3.0.0`):

- **TLC model checks (`results/tlc-results.json`):** 139 checks total (87 PASS, 52 FAIL; all failures are expected counterexamples for open bugs or historical pre-fix modes).
- **Trace validation (`results/trace-validation.json`):** 36/36 traces admitted (163 total JS transitions), 0 diverged, 0 vacuous passes (`initialStates >= 1`, `reachedEnd = true`, `distinctStates >= traceLength` on every trace).
- **Property-based tests (`results/property-tests.json`):** 10/16 passed, 6 failed (200 runs per property, deterministic seeds).
  - Added `PBT-8` verifying PR #199 top-level `computed()` evaluation in `subscribe`/`onUpdate` snapshots with accurate `prev` while `getState()` stays raw (PASS, 200/200 runs).
  - Added `PBT-H8` verifying PR #198 nested object writes, nested deletes, and array mutations record history entries and undo cleanly via `back()` (PASS, 200/200 runs).
- **Core reproductions (`results/repro-bugs.json`):** 5/18 reproduced (down from 6/18 at `a8e0affb`): `CE-5` no longer reproduces on subscriber snapshots after PR #199 (`typeof state.c1 in snapshots=["number","number"]`). Remaining 5: `CE-1` partial, `CE-6` partial, `CE-7` documented behavior, `CE-8` open bug, `BUG-95-2` open bug.
- **History reproductions (`results/repro-history.json`):** 8/13 reproduced (2 controls; down from 9/13 at `a8e0affb`): `HIST-10` (nested writes, nested deletes, and array mutations) no longer reproduces after PR #198 (`0/5` missed). Remaining 8: `HIST-1` through `HIST-7` and `HIST-11` (top-level added key survives `back()`; nested added key is removed by `back()`).

## Changes from a8e0affb to fc01b76f (`jods@3.1.0`)

- `src/core/store/state.ts` & `src/core/store/subscription.ts` (`8202c425`, `bf2bcfc5`, `bbb1f771`, PR #199 / #197): added `snapshotForSubscriber` (`state.ts:76-101`) and `evaluatedWaveSnap` (`subscription.ts:43-72`) so `onUpdate`/`subscribe`/`setState` snapshots evaluate tracked top-level `computed()` keys and reuse the prior evaluated snapshot (`pe`) as `prev`. `getState()` intentionally stays raw, nested objects keep identity, and nested computed keys remain wrappers. Resolves `CE-5` for subscriber snapshots; verified by `repro-bugs.mjs` (`CE-5` -> `NOT_REPRO`) and new `PBT-8`.
- `src/history/core.ts` (`04d6d324`, PR #198 / #196): `History` now subscribes via `store.subscribe(() => { ... })` and compares `store.getState()` against the detached `lastProcessedState` JSON and deep-cloned `previousEntry.state`, removing `aliasArmed`/`observedState`/`sharesContainer`. Fixes `HIST-10` (all 5 nested/array mutation cases now record entries); verified by `repro-history.mjs` (`HIST-10` -> `NOT_REPRO`) and new `PBT-H8`.
- `src/element/index.ts` (`41d76587`, PR #190): added `JodsElement.define(tag)` static registration helper (`lines 155-159`). Noted as unmodeled convenience helper in `ElementBinding.tla`, `COVERAGE.md`, and `coverage.json`.
- All TLA+ header comments, `COVERAGE.md`, `coverage.json`, `BUG_COVERAGE.md`, and `BUG_COVERAGE.json` line references are refreshed to `fc01b76f`.

## Earlier Changes (7ba791bd to a8e0affb, `jods@3.0.0`)

- `src/batch/index.ts` & `src/core/batch-hook.ts` (`8f45e4b8`, `dcefee27`, PR #170): moved `batch`, `beginBatch`, and `commitBatch` off the store instance onto optional `jods/batch`; shared `batchStack` (`Symbol.for("jods.bh")`) and `signalDeferral` (`Symbol.for("jods.sd")`) on `globalThis` for mixed ESM/CJS loads. Checkers resolve `dist/batch.js` via `JODS_BATCH_URL()` in `checkers/paths.mjs`.
- `src/` layout cleanup (`8f45e4b8`, PR #170): moved `computed`, `diff`, `json`, `history`, and `life-cycle` out of `src/core/` to top-level `src/` folders.

## Earlier Changes (25abae0f to 7ba791bd, `jods@2.4.0`)

- `src/history/core.ts` (`7a25a6c0`, PR #116): implemented `throttleMs` trailing-snapshot coalescing (`scheduleCapture`, `flushPendingCapture`, `cancelPendingCapture`), flush before `travelTo`/`back`/`forward`/`clear`, and cancel on `destroy`. Modeled in `HistoryCore.tla` (`ThrottleCoalesced`, `DoFlush`, `flushes`); pre-#116 behavior preserved in `Mode = "main_25abae0f"`.
- `src/element/index.ts` (`bf76d3e4`, `eba93db9`, `e84c870c`, `a4a97e0e`, `0c860cbe`, `jods@2.3.0`/`2.3.1`): added plain-object `static props` with attribute coercion and dev-only deep-freeze of mutable defaults (`dist/element.dev.js`).
- `src/list/index.ts` (`a636d8bf`, `de67639c`, PR #112): added optional standalone `jods/list` keyed DOM reconciliation helper (600 B cap, 0 core imports). Inventoried as unmodeled in `COVERAGE.md` / `coverage.json`.
- `package.json` / build (`5082a7f9`, PR #118): fixed `node16`/`nodenext` `.d.ts`/`.d.cts` declaration resolution. `ISSUE-118` marked `fixed_on_main` in `BUG_COVERAGE.md` / `BUG_COVERAGE.json`.

Council rulings (2026-12-19, updated for `jods@3.1.0`):
- BUG-95-2: genuine open bug (GitHub issue #95 is closed, but the behavior still reproduces on `fc01b76f`).
- CE-5: **FIXED for subscriber snapshots** in PR #199 (`jods@3.1.0`); `getState()` intentionally stays raw (and `json()` evaluates computeds).
- CE-7: documented behavior / doc clarification, not a bug (`docs/docs/batch.md` explicitly states pre-throw writes are applied).
- CE-6 (low-severity, partially fixed) and CE-8: real open bugs on `main` @ `fc01b76f`.
- HIST-10: **FIXED** in PR #198 (`04d6d324`, `jods@3.1.0`); nested writes, nested deletes, and array mutations now record history entries.
