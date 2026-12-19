# Jods Formal Verification (`formal/`)

Formal TLA+ specifications, TLC model checking, TLC trace validation against real JavaScript execution, `fast-check` property-based tests, and bug coverage mapping for `clamstew/jods`.

- **Repository:** `clamstew/jods` (default branch `main`)
- **Pinned Commit SHA:** `25abae0f0d4a9c2c9845a0afe281a844c58dd285` (`25abae0f`, origin/main on 2026-12-19, after PR #150 and PR #151; previous pin `35876335` after PR #108 / release/docs). Previous baselines `a2af28f` and `40597ec`. JavaScript checkers (trace validation, property tests, reproductions) run against the build of this commit.
- **TLC mode `main`:** encodes the behaviour of `main` @ `25abae0f`, including per-store batch scoping from PR #97 and the batch dependency filter. Historical modes `main_40597ec` (`StoreCore`, `MultiStoreBatch` and `HistoryCore`), `main_f4c60f9` (`ComputedEdgeCases` only) and `main_e857da1` are kept for comparison. Historical mode `main_a2af28f` (`ElementBinding` only) keeps the `a2af28f` double initial paint. See the sections `Checker Results at 25abae0f` and `Changes from a2af28f to 25abae0f` below.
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
git checkout --detach 25abae0f0d4a9c2c9845a0afe281a844c58dd285
pnpm install
pnpm build

# Install checker dependencies (fast-check) inside the formal/ folder.
# No lockfile is committed; fast-check 3.23.2 was used for the recorded results.
cd formal
pnpm install
```

The checkers import `<repo>/dist/index.js` and `<repo>/dist/history.js`, where `<repo>` is the parent of `formal/` (the repository root when `formal/` is committed in `clamstew/jods`). Set `JODS_REPO_ROOT=/path/to/jods` to check a different built checkout. Set `TLA2TOOLS_JAR=/path/to/tla2tools.jar` if the jar is not at `formal/tools/tla2tools.jar`.

## How to Run

Run these from `formal/`. `pnpm trace`, `pnpm pbt`, `pnpm repro` and `pnpm repro:history` need a built `dist/`; `pnpm tlc` / `pnpm all` only run TLC and do not need `dist/`.

```bash
# All 134 TLC checks across 8 specs -> results/tlc-results.json (about 2 minutes)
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

Local runs write their JSON outputs to `formal/results/`, which is gitignored (together with `formal/tools/`, `formal/tla/states/` and `formal/node_modules/`; see `formal/.gitignore`), so a run does not dirty `git status`. `results/` is created automatically if it does not exist. The pinned `25abae0f` TLC state counts and summary tables are kept in this README and in `BUG_COVERAGE.md`. Checkers exit 0 even when a reproduction reproduces or a property fails: read the printed summary. In TLC output, FAIL means the invariant has a counterexample, which is expected for bug-tracking invariants (see BUG_COVERAGE.md).

A trace counts as admitted only if TLC computed at least one initial state, explored at least one distinct state per recorded observation, and reached `pc = Len(Trace)` (checked with the `TraceComplete` invariant). A run that explores no states, for example because the trace initial observation does not match the model `Init`, is reported as DIVERGED, not admitted. Each `results/trace-validation.json` entry records `initialStates`, `distinctStates`, `traceLength` and `reachedEnd`.

## Modes

- `main`: behaviour of `main` @ `25abae0f`.
- `main_a2af28f`: `ElementBinding` only; behaviour of `main` @ `a2af28f` before PR #108 (two initial paints for two stores), kept for comparison.
- `main_40597ec`: `StoreCore`, `MultiStoreBatch` and `HistoryCore` only; behaviour of `main` @ `40597ec` before the #94-#101 stack, kept for comparison.
- `main_f4c60f9`: `ComputedEdgeCases` only; behaviour of `main` @ `f4c60f9` before PR #121, kept for comparison.
- `main_e857da1`: earlier baseline behaviour, kept so previous results can be reproduced.
- `fixed`, `fixed_pr107`, `fixed_pr108`, `fixed_pr121`, `fixed_all`, `pre_77`, `pre_79`: proposed fixes / historical versions.

## TLC Results (134 checks, 84 pass, 50 fail)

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
| `HistoryCore` | `main_throttle100` | `TypeOK` | **PASS** | 1012871 / 511467 |
| `HistoryCore` | `main_throttle100` | `StateMatchesCurrentEntry` | **FAIL** | 628 / 495 |
| `HistoryCore` | `main_throttle100` | `ComputedMatchesHistoryPosition` | **FAIL** | 485 / 389 |
| `HistoryCore` | `main_throttle100` | `RecordingConsistent` | **PASS** | 1012871 / 511467 |
| `HistoryCore` | `main_throttle100` | `ThrottleCoalescesWrites` | **FAIL** | 133 / 94 |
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
| `tla/StoreCore.tla` | `d478faeac96c637bd661839336ea44a5a0fbaa926c30271e7688f718106016f7` |
| `tla/StoreCore.cfg` | `b2d9eaa71bceb3f29d6d2c5b8aa618832b120f4f835d94af479029e98ecf64ae` |
| `tla/ComputedCore.tla` | `2ece4ffa8c3bc8be6418af47e996fdb9d94bdce5af29760c4be23566e7bf69f5` |
| `tla/ComputedCore.cfg` | `c88502604682bbd06abfb5bf9a65b92795052c5a69506d32d67805ec6755de55` |
| `tla/MultiStoreBatch.tla` | `692ccf6d66836adb7d55f239e2dc8e96ed311db8ea42f79d4da69070197e51b1` |
| `tla/MultiStoreBatch.cfg` | `6df4cdfba4b6b31d1fae429e8fdb62fb1f31da0358a9e944d4a6345403f0a7e2` |
| `tla/NestedAndNotify.tla` | `bf812cfda5409a10ac20886dd753843ccdfb74cb73905e307e1163597acd2fc5` |
| `tla/NestedAndNotify.cfg` | `5494416e7602eaf08655bde43864bf2efa2a47956dbbd0f03474bfb1e0956990` |
| `tla/DynamicDeps.tla` | `8b801a7bba172cd03792ff7a0208de53e1e80062ce63fdf94197ae2ba7ae3ec5` |
| `tla/DynamicDeps.cfg` | `43758d4f03713425f32a475595d0605253a822a1e5be603abed50209221dbb3c` |
| `tla/ComputedEdgeCases.tla` | `64f258fe1a49ae9cf886ecd430b61e9649e92bf722a3bbe55292038046abef27` |
| `tla/ComputedEdgeCases.cfg` | `ea2435899a5870e6311d2f3ea55a5e271d7c64891279d21b654e6e8198bde5d1` |
| `tla/ElementBinding.tla` | `fbbc2ced6ab7d8144590aa8a8fd8c6c71f7001ba23591343e45478b4a67873ec` |
| `tla/ElementBinding.cfg` | `ea2435899a5870e6311d2f3ea55a5e271d7c64891279d21b654e6e8198bde5d1` |
| `tla/StoreCoreTrace.tla` | `858b9e9559da9c544a856eb6d3bf288cabb08c0c56fd28d0772154535c79fcfe` |
| `tla/ComputedCoreTrace.tla` | `2cd0f491f81c8ee0dea83ac717f93e1fc5d3878692af41c7d10c6daba775cf7e` |
| `tla/MultiStoreBatchTrace.tla` | `417b0dd6491e95d6663227206f85e4b9f0341c6b752079d8d50caff0f103f25c` |
| `tla/HistoryCore.tla` | `9437d9619aece96f1ebddf855ac09966525644636ade0e6d6718d848127142cb` |
| `tla/HistoryCore.cfg` | `51e4b37d6f96679758b5cbcddae5b011140a5a4d8c38fe8873e634756a961e0a` |
| `tla/HistoryCoreTrace.tla` | `85625bb002183c2f778fe48d7593955fe7e45574ca73a884fd6c22732512d4ec` |

## Checker Results at 25abae0f

Comparison with the previous pin, `a2af28f`:

| Checker | `a2af28f` | `25abae0f` |
|---|---|---|
| TLC | 131 checks: 81 pass, 50 fail | 134 checks: 84 pass, 50 fail (adds 3 historical `main_a2af28f` checks for `ElementBinding`; `ElementBinding` `main` `SingleInitialPaint` changed from FAIL to PASS) |
| Trace validation | 35/35 admitted (160 JS transitions) | 35/35 admitted (160 JS transitions); every trace has `initialStates >= 1`, `distinctStates >= traceLength`, `reachedEnd = true` |
| Property tests | 7/13 pass | 7/13 pass; still failing: PBT-3, PBT-4, PBT-6, PBT-H3, PBT-H4, PBT-H5 |
| Core reproductions | 6/18 reproduce | 6/18 reproduce (CE-1 partial, CE-5, CE-6 partial, CE-7, CE-8, BUG-95-2) |
| History reproductions | 10/13 reproduce (+2 controls) | 10/13 reproduce (+2 controls); HIST-1 to HIST-8, HIST-10, HIST-11 |

Before the models were updated, the unmodified `a2af28f` suite run against `25abae0f` gave the same results as on `a2af28f`, except that `ElementBinding` mode `main` still modelled the pre-#108 double initial paint while the JavaScript on `25abae0f` paints once. A jsdom probe with an element bound to two stores showed 2 initial paints on `a2af28f` and 1 on `25abae0f`, and 1 paint on reconnect on `25abae0f` (2 on `a2af28f`). After updating `ElementBinding`, `SingleInitialPaint` passes in mode `main`.

Commits from `a2af28f` to `25abae0f`: `aa930e8`, `3a390f2`, `4a7a7a6` (PR #108 branch), `6c19288`, `c2c8334` (README SVGs), `9cd55ec` (merge PR #108), `ac8c73a`, `057caa0` (version packages, merge PR #147), `3587633` (docs). Source changes under `src/` are in `src/core/batch.ts`, `computed.ts`, `json.ts`, `signal.ts`, `state.ts`, `subscription.ts`, `traps/get.ts`, the new `src/core/store/subscriber-bag.ts`, and `src/element/index.ts`. `src/core/history`, `traps/set.ts`, `traps/delete.ts` and `proxy.ts` are unchanged.

Council classification of the reproducing items (2026-12-19), still applied at `25abae0f`: CE-1 (partial), CE-6 (low-severity, partially fixed), CE-8 and BUG-95-2 are real open bugs; CE-5 is a contract/doc mismatch; CE-7 is documented behavior; HIST-10 is a design/bundle trade-off.

## Changes from a2af28f to 25abae0f

- `ElementBinding.tla` (regression sketch): mode `main` now uses the single initial paint of PR #108 (`connectedCallback` collects the connect-time subscriptions with `withSubscriberBag` and calls `_paint()` once, `src/element/index.ts:38-73`). The old double initial paint is kept as historical mode `main_a2af28f`, and `checkers/run-all.mjs` adds its 3 checks.
- Source line references in the coverage maps, checker comments and spec comments were remapped from `a2af28f` to `25abae0f` and checked by hand where lines were rewritten or moved (`detachBatchState` call moved before `batchStack.push` in `batch.ts`; `currentSubscriber` moved from `signal.ts` to `subscriber-bag.ts`; rewritten `src/element/index.ts`). Bug source lines labelled `e857da1` in `BUG_COVERAGE` still cite `e857da1`.
- ISSUE-105-ELEMENT-PAINT status changed from `fixed_in_open_pr` to `fixed_on_main` because PR #108 merged.

## Checker Results at a2af28f

Comparison with the previous pin, `40597ec` (before the #94-#101 performance stack):

| Checker | `40597ec` | `a2af28f` |
|---|---|---|
| TLC | 115 checks: 73 pass, 42 fail | 131 checks: 81 pass, 50 fail (adds 16 historical `main_40597ec` checks) |
| Trace validation | 35/35 admitted (160 JS transitions) | 35/35 admitted (160 JS transitions); every trace has `initialStates >= 1`, `distinctStates >= traceLength`, `reachedEnd = true` |
| Property tests | 7/13 pass | 7/13 pass; still failing: PBT-3, PBT-4, PBT-6, PBT-H3, PBT-H4, PBT-H5 |
| Core reproductions | 6/18 reproduce | 6/18 reproduce, but CE-6 only partially (see below) |
| History reproductions | 11/13 reproduce (+2 controls) | 10/13 reproduce (+2 controls); HIST-9 no longer reproduces |

Before the models were updated, the unmodified `40597ec` suite run against `a2af28f` diverged on StoreCore trace S5 (empty batch, CE-6) and MultiStoreBatch trace M2 (write to store B inside `A.batch()`), and the history trace run crashed because a plain overwrite of a computed now throws. After updating `Mode = "main"` for `a2af28f`, all 35 traces are admitted.

What #94-#101 changed in the reproduced behaviour:

- **CE-6 (partially fixed):** an empty `store.batch(() => {})`, or a batch whose writes are all no-ops, no longer notifies dependency-tracking subscribers, but global (snapshot-only) subscribers are still notified at commit (`flushOuterBatchNotifications` iterates `sc.globals`, `batch.ts:79-94`). CE-6 is still counted as reproduced because a subscriber is still notified spuriously.
- **CE-2 stays fixed,** but the mechanism changed: since PR #97 a write to store B while only store A is batching notifies B immediately, instead of queueing it until the outer commit.
- **HIST-9 fixed:** a computed assigned inside `store.batch()` is now registered for history (`set.ts:86-91`), like one assigned outside a batch. A plain overwrite of any computed now throws, so the HIST-9 check replaces the batch-assigned computed with another computed and travels back; on `a2af28f` the original definition is restored.
- **Still reproduce:** CE-1 (partial: a nested `B.batch()` inside `A.batch()` still leaves B's `STORE_QUIET` stuck, so later ordinary writes on B are dropped), CE-5 (contract/doc mismatch), CE-7 (documented behavior), CE-8 (`setState()` inside a batch still notifies mid-batch, and the global subscriber is notified again at commit), BUG-95-2, HIST-1 to HIST-8, HIST-10 and HIST-11.

- Council classification of the reproducing items (2026-12-19), still applied at `a2af28f`:
  - Real open bugs on `main` @ `a2af28f`: CE-1 (partial), CE-6 (low-severity, partially fixed), CE-8, and BUG-95-2, "Subscriber reading a not-yet-present key (s.c) is skipped when that key is added" (genuine bug; GitHub issue #95 is closed, but this behavior still reproduces on `a2af28f`).
  - CE-5: contract/doc mismatch, not a plain bug. `types.ts:9-11` promises "Get a JSON-serializable snapshot of the current state", while `getState()` returns raw computed functions. Whether to evaluate computeds or update the JSDoc is a call for Clay given the 5 kB `{ store }` bundle cap.
  - CE-7: documented behavior / doc clarification, NOT a bug. `docs/docs/batch.md` explicitly says pre-throw writes apply; the docs just omit saying subscribers are notified.
  - History: HIST-1 to HIST-7 and HIST-11 are bugs; HIST-9 is fixed on `a2af28f`; HIST-8 is a documented limitation (#116); HIST-10 (nested/array changes not recorded in history in 4 of 5 cases) is a design/bundle trade-off for Clay rather than an unambiguous bug.
  - These rulings change classifications only; the coverage counts in `BUG_COVERAGE.md` (35 tracked, 20 covered, 4 partly covered, 2 uncovered, 9 outside formal modeling) are unchanged.
- BUG-120-2 and BUG-120-3 were fixed by PR #121 and still do not reproduce on `a2af28f`.

## Changes from 40597ec to a2af28f

- `StoreCore.tla`: added the variable `batchChanged` (keys whose value changed during the current outer batch) and `CommitNotify`. In mode `main`, an outer batch commit notifies every global subscriber and notifies a dependency-tracking subscriber only if one of its tracked keys changed (`set.ts:93-96`, `batch.ts:79-94`). Historical mode `main_40597ec` keeps the old commit behaviour, where every active subscriber was notified.
- `MultiStoreBatch.tla`: in mode `main`, a write is deferred only while the written store itself is batching (`isBatchingStore(sc)`, `batch.ts:51-53`), matching PR #97. Historical mode `main_40597ec` keeps global deferral. `AllStoresNotifiedWhenIdle` still fails in mode `main`; the remaining stuck-quiet behaviour of CE-1 is the cause.
- `HistoryCore.tla`: in mode `main`, a computed assigned inside a batch is registered. `OverwritePlain` is reachable only in historical mode `main_40597ec`; on `a2af28f` a plain overwrite of a computed throws. The trace H13 now replaces the batch-assigned computed with another computed instead of a plain value.
- Trace spec `StoreCoreTrace.tla` includes `batchChanged` in its variable tuples.
- Source line references in the coverage maps and comments were remapped to `a2af28f` and checked by hand where the automatic remap landed inside rewritten code. Bug source lines labelled `e857da1` in `BUG_COVERAGE` still cite `e857da1`.
- Earlier fixes kept: `StoreCore` `selfReentered` is no longer both assigned and listed in `UNCHANGED`; `HistoryCore.Init` starts `count` at 1; trace admission rejects runs that explore no states. No TLC run in this suite reports a variable changed while specified as `UNCHANGED`.

TLC pass/fail verdicts of the checks that existed at `40597ec` are unchanged at `a2af28f`. The suite now runs 131 checks: 81 pass, 50 fail; the 16 added checks are the historical `main_40597ec` modes, whose verdicts match the old `40597ec` `main` mode. State counts of failing checks vary between runs because TLC uses parallel workers and stops at the first violation.
