# Jods Formal Verification (`formal/`)

> Newer work lives in [`live/`](./live/README.md) (7.0 `jods/live` model) and [`protocols/`](./protocols/README.md). On `jods@7.0.0` (`main` @ `795fe5753`), the four core JavaScript checkers (`trace-validator.mjs`, `property-tests.mjs`, `repro-bugs.mjs`, `repro-history.mjs`) were ported to the 7.0 API during 7.0 development (`c870fd0d6`, `e35243bc6`) and re-verified at `795fe5753`. Retirements: `CE-10`/`PBT-7` (`skipInitialCall` removed in `aada4959f`), `M2`/`M3` (per-store batches removed in `ea7d2abdf`), and `PBT-11` plus 6.x `jods/persist` protocol checkers (`jods/persist` removed in `c056e2522`). All live source line references are pinned to `795fe5753`.

Formal TLA+ specifications, TLC model checking, TLC trace validation against real JavaScript execution, `fast-check` property-based tests, and bug coverage mapping for `clamstew/jods`.

- **Repository:** `clamstew/jods` (default branch `main`)
- **Pinned Commit SHA:** `795fe5753f573a3cdbe03db1802c6c3251fc431d` (`795fe5753`, `jods@7.0.0`, tag `v7.0.0`, Release PR #771, Jods 7.0 PR #770; previous pin `de73658a3`, `jods@6.3.0`; `jods@6.3.1` `87869954c` was never pinned on `main` because #769 was superseded). Previous baselines `de73658a3`, `f2ed94d8c`, `8c4d83ea`, `39b5097f`, `68e2f9654`, `e434023bb`, `4edf0dba2`, `c479ad6ff`, `fea769bcf`, `6259ec670`, `c3bacb887`, `8482c1d9d`, `7c170c466`, `9ebb87513`, `6cd65753a`, `97921d84`, `cdc267c0`, `81a06e9c`, `2f11d16d`, `fc01b76f`, `a8e0affb`, `7ba791bd`, `25abae0f`, `a2af28f`, and `40597ec`. JavaScript checkers (trace validation, property tests, reproductions) run against the build of this commit.
- **TLC mode `main`:** the TLA+ models were not rewritten for `jods@7.0.0` (see the 7.0.0 update below for the 7.0 behaviour they do not model); this mode still encodes the behaviour of `main` @ `de73658a3` (`jods@6.3.0` read-log engine in `src/core/store/engine.ts`, with PR #598 fine-grained `onUpdate()`/`subscribe()` tracking, PR #607 `Symbol.dispose` alias on `api.subscribe`, PR #682 keeping user Symbol keys out of reactive tracking [outside the string-key TLA+ models], PR #709 `json()` copy invalidation hook, and PR #711 live-wrapped `pop()`/`shift()`/`splice()` return values), where empty batches no longer notify (`CE-6` FIXED) and throwing `batch(A, fn)` unwinds cross-store `beginBatch(B)` frames (`FV-500-1` FIXED in PR #559). `HistoryCore.tla` models 6.0/6.1/6.2 change-based `Step[]` undo (`src/history/core.ts:1-205`, default release mode `v610` [aliases `main`, `fixed`, `tla/HistoryCore.cfg`] encoding PR #650's per-step pre-key rule, plus historical modes `v600` [`tla/HistoryCoreV600.cfg`] and `pr650a` [`tla/HistoryCorePr650a.cfg`], with throttled and inactive variants). Historical modes `main_7c170c46` (`jods@5.0.1`, before PR #559) and `main_9ebb8751` (`jods@4.10.0`) are preserved alongside `main_97921d84`, `main_40597ec`, `main_f4c60f9`, `main_a2af28f`, and `main_e857da1` for comparison. See `Checker Results at de73658a3` below.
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
git checkout --detach de73658a3aab2b8273f622ab2929c1a42d1112e2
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
# All 174 TLC checks across 8 specs -> results/tlc-results.json (about 2 minutes)
pnpm tlc        # same as: pnpm all

# TLC trace validation against dist/ -> results/trace-validation.json
pnpm trace

# Standalone JS bug reproductions -> results/repro-bugs.json
pnpm repro

# History reproductions (HIST-1..HIST-11, HIST-3b + 2 controls) -> results/repro-history.json
pnpm repro:history

# fast-check property tests -> results/property-tests.json
pnpm pbt

# A single TLC run by hand (each .cfg models `main` behaviour where the spec has modes; HistoryCore.cfg uses the equivalent `v610`)
cd tla
java -XX:+UseParallelGC -cp ../tools/tla2tools.jar tlc2.TLC -deadlock -cleanup -config HistoryCore.cfg HistoryCore.tla
# One invariant in a chosen mode:
printf 'SPECIFICATION Spec\nCONSTANTS\n    Mode = "v610"\n    MaxCount = 3\n    MaxEntries = 3\n    ThrottleMs = 0\n    MaxSteps = 5\n    StartActive = TRUE\nINVARIANT ComputedMatchesHistoryPosition\n' > /tmp/hc.cfg
java -cp ../tools/tla2tools.jar tlc2.TLC -deadlock -cleanup -config /tmp/hc.cfg HistoryCore.tla
```

Local runs write their JSON outputs to `formal/results/`, which is gitignored (together with `formal/tools/`, `formal/tla/states/` and `formal/node_modules/`; see `formal/.gitignore`), so a run does not dirty `git status`. `results/` is created automatically if it does not exist. The pinned `9ebb87513` (`jods@4.10.0`) TLC state counts and summary tables are kept in this README and in `BUG_COVERAGE.md` (with historical rows for the other specs retained for comparison; `HistoryCore` uses the current modes listed under Modes). Checkers exit 0 even when a reproduction reproduces or a property fails: read the printed summary. In TLC output, FAIL means the invariant has a counterexample, which is expected for bug-tracking invariants (see BUG_COVERAGE.md).

A trace counts as admitted only if TLC computed at least one initial state, explored at least one distinct state per recorded observation, and reached `pc = Len(Trace)` (checked with the `TraceComplete` invariant). A run that explores no states, for example because the trace initial observation does not match the model `Init`, is reported as DIVERGED, not admitted. Each `results/trace-validation.json` entry records `initialStates`, `distinctStates`, `traceLength` and `reachedEnd`.

## Modes

- `main`: behaviour of `main` @ `de73658a3` (`jods@6.3.0` read-log engine): `CE-6` fixed (empty batch notifies zero subscribers), `FV-500-1` fixed (throwing `batch(A, fn)` unwinds cross-store `beginBatch(B)` frames), `FV-500-PEEK` fixed, PR #598 fine-grained `subscribe()`/`onUpdate()` tracking (`Slot`/`deep` removed), PR #607 `Symbol.dispose` alias on `api.subscribe` (teardown semantics unchanged). `HistoryCore.tla` models 6.1.0-6.3.0 change-based undo (default mode `v610`, historical `v600` and `pr650a`).
- `main_7c170c46`: `MultiStoreBatch` only; historical behaviour of `main` @ `7c170c466` (`jods@5.0.1`, before PR #559 `FV-500-1` fix), kept for comparison.
- `main_9ebb8751`: historical `main` @ `9ebb87513` (`jods@4.10.0`, pre-5.0.0 signal core: partial `CE-6` and `computed-registry.ts` `HIST-2..7`).
- `main_97921d84`: `StoreCore`, `MultiStoreBatch`, and `DynamicDeps`; behaviour of `main` @ `97921d84` (`jods@3.4.0`, before CE-1, CE-8, and BUG-95-2 fixes), kept for comparison.
- `v610` (aliases `main`, `fixed`): `HistoryCore` only; `jods@6.1.0`-`6.3.0` release behaviour @ `de73658a3` (`tla/HistoryCore.cfg`, PR #650 fixing issue #649; unchanged in 6.2.0-6.3.0). Each step records pre-step own keys `had[2] = Object.keys(was)` once in `note()`, `go()` guards `stays()` with `back || k in was || !had[2]?.includes(k)`, and `differ()` shares the same guard. Passes all 7 invariants.
- `v600`: `HistoryCore` only; historical `jods@6.0.0` behaviour @ `e434023bb` (`tla/HistoryCoreV600.cfg`). Reproduces #649: redo or forward travel across a deleted computed resurrects it.
- `pr650a`: `HistoryCore` only; historical first attempt of fix PR #650 (`715b4427`, `tla/HistoryCorePr650a.cfg`). Fixes #649 but drops a computed added after `undo()` on redo.
- `HistoryCore` variants in `checkers/run-all.mjs`: `v610_throttle100`, `v600_throttle100`, and `pr650a_throttle100` (`ThrottleMs = 100`), plus `v610_inactive` and `v600_inactive` (`StartActive = FALSE`). This gives 8 configs x 7 invariants; all use `MaxSteps = 5`, `MaxCount = 3`, and `MaxEntries = 3`.
- `main_a2af28f`: `ElementBinding` only; behaviour of `main` @ `a2af28f` before PR #108 (two initial paints for two stores), kept for comparison.
- `main_40597ec`: `StoreCore` and `MultiStoreBatch` only; behaviour of `main` @ `40597ec` before the #94-#101 stack, kept for comparison.
- `main_f4c60f9`: `ComputedEdgeCases` only; behaviour of `main` @ `f4c60f9` before PR #121, kept for comparison.
- `main_e857da1`: earlier baseline behaviour, kept so previous results can be reproduced.
- `fixed`, `fixed_pr107`, `fixed_pr108`, `fixed_pr121`, `fixed_all`, `pre_77`, `pre_79`: proposed fixes / historical versions.

## TLC Results (174 checks, 126 pass, 48 fail)

In PR #651, the `HistoryCore` matrix went from 10 configs x 5 invariants (50 checks, 12 expected counterexamples) to 8 configs x 7 invariants (56 checks, 8 expected counterexamples), which is why the totals moved from 168 checks (116 pass, 52 expected counterexamples) to 174 checks (126 pass, 48 expected counterexamples).

| Spec | Mode | Property | Kind | Result | States Generated | Distinct States |
|---|---|---|---|---|---:|---:|
| StoreCore | `main_e857da1` | `TypeOK` | INVARIANT | **PASS** | 72769 | 29008 |
| StoreCore | `main_e857da1` | `NoNotifyAfterUnsub` | INVARIANT | **PASS** | 72769 | 29008 |
| StoreCore | `main_e857da1` | `CleanFlagsWhenIdle` | INVARIANT | **FAIL** | 71 | 62 |
| StoreCore | `main_e857da1` | `NoSpuriousEmptyBatchNotify` | INVARIANT | **FAIL** | 1627 | 1346 |
| StoreCore | `main_e857da1` | `NoNotifyOnThrowingBatch` | INVARIANT | **FAIL** | 2010 | 1640 |
| StoreCore | `main_e857da1` | `NoNotifyInsideBatch` | INVARIANT | **FAIL** | 1697 | 1398 |
| StoreCore | `main_e857da1` | `LatestStateWhenIdle` | INVARIANT | **FAIL** | 69 | 61 |
| StoreCore | `main_e857da1` | `EventuallyBatchCompletes` | PROPERTY | **PASS** | 72769 | 29008 |
| ComputedCore | `main_e857da1` | `TypeOK` | INVARIANT | **PASS** | 3026 | 1419 |
| ComputedCore | `main_e857da1` | `C1FreshOutsideBatch` | INVARIANT | **PASS** | 3026 | 1419 |
| ComputedCore | `main_e857da1` | `C2FreshOutsideBatch` | INVARIANT | **FAIL** | 476 | 277 |
| ComputedCore | `main_e857da1` | `C1FreshMidBatch` | INVARIANT | **FAIL** | 292 | 180 |
| ComputedCore | `main_e857da1` | `BatchSnapshotFresh` | INVARIANT | **FAIL** | 616 | 340 |
| MultiStoreBatch | `main_e857da1` | `TypeOK` | INVARIANT | **PASS** | 593 | 295 |
| MultiStoreBatch | `main_e857da1` | `NoStuckQuietFlag` | INVARIANT | **FAIL** | 250 | 150 |
| MultiStoreBatch | `main_e857da1` | `AllStoresNotifiedWhenIdle` | INVARIANT | **FAIL** | 223 | 124 |
| NestedAndNotify | `pre_77` | `BatchCoalescesToSingleNotify` | INVARIANT | **FAIL** | 932 | 403 |
| NestedAndNotify | `pre_79` | `WholeStoreNotifiedOnNestedWrite` | INVARIANT | **FAIL** | 25 | 20 |
| NestedAndNotify | `main_e857da1` | `TypeOK` | INVARIANT | **PASS** | 947 | 466 |
| NestedAndNotify | `main_e857da1` | `WholeStoreNotifiedOnNestedWrite` | INVARIANT | **PASS** | 947 | 466 |
| NestedAndNotify | `main_e857da1` | `BatchCoalescesToSingleNotify` | INVARIANT | **PASS** | 947 | 466 |
| NestedAndNotify | `main_e857da1` | `SetStateNotifiesAfterNestedWrite` | INVARIANT | **FAIL** | 65 | 56 |
| NestedAndNotify | `main_e857da1` | `AtMostOneNotifyPerWrite` | INVARIANT | **FAIL** | 2 | 2 |
| NestedAndNotify | `fixed` | `WholeStoreNotifiedOnNestedWrite` | INVARIANT | **PASS** | 632 | 285 |
| NestedAndNotify | `fixed` | `BatchCoalescesToSingleNotify` | INVARIANT | **PASS** | 632 | 285 |
| NestedAndNotify | `fixed` | `SetStateNotifiesAfterNestedWrite` | INVARIANT | **PASS** | 632 | 285 |
| NestedAndNotify | `fixed` | `AtMostOneNotifyPerWrite` | INVARIANT | **PASS** | 632 | 285 |
| DynamicDeps | `main_e857da1` | `TypeOK` | INVARIANT | **PASS** | 554 | 204 |
| DynamicDeps | `main_e857da1` | `ConditionalDepNotifiesAfterBranchFlip` | INVARIANT | **FAIL** | 266 | 130 |
| DynamicDeps | `main_e857da1` | `NewKeyNotifiesSubscriber` | INVARIANT | **FAIL** | 115 | 71 |
| DynamicDeps | `main_e857da1` | `NoLeakedTrackingAfterThrow` | INVARIANT | **FAIL** | 105 | 49 |
| DynamicDeps | `hypothetical_fix_all_95` | `ConditionalDepNotifiesAfterBranchFlip` | INVARIANT | **PASS** | 229 | 64 |
| DynamicDeps | `hypothetical_fix_all_95` | `NewKeyNotifiesSubscriber` | INVARIANT | **PASS** | 229 | 64 |
| DynamicDeps | `hypothetical_fix_all_95` | `NoLeakedTrackingAfterThrow` | INVARIANT | **PASS** | 229 | 64 |
| ComputedEdgeCases | `main_e857da1` | `TypeOK` | INVARIANT | **PASS** | 228 | 109 |
| ComputedEdgeCases | `main_e857da1` | `ArrayLengthComputedFresh` | INVARIANT | **FAIL** | 61 | 50 |
| ComputedEdgeCases | `main_e857da1` | `NestedComputedReplaceFresh` | INVARIANT | **FAIL** | 24 | 23 |
| ComputedEdgeCases | `main_e857da1` | `DeleteRefreshesComputed` | INVARIANT | **FAIL** | 139 | 86 |
| ComputedEdgeCases | `fixed_pr121` | `ArrayLengthComputedFresh` | INVARIANT | **PASS** | 243 | 124 |
| ComputedEdgeCases | `fixed_pr121` | `NestedComputedReplaceFresh` | INVARIANT | **FAIL** | 157 | 96 |
| ComputedEdgeCases | `fixed_pr121` | `DeleteRefreshesComputed` | INVARIANT | **FAIL** | 147 | 93 |
| ComputedEdgeCases | `fixed_all` | `ArrayLengthComputedFresh` | INVARIANT | **PASS** | 228 | 109 |
| ComputedEdgeCases | `fixed_all` | `NestedComputedReplaceFresh` | INVARIANT | **PASS** | 228 | 109 |
| ComputedEdgeCases | `fixed_all` | `DeleteRefreshesComputed` | INVARIANT | **PASS** | 228 | 109 |
| ElementBinding | `main_e857da1` | `TypeOK` | INVARIANT | **PASS** | 11 | 10 |
| ElementBinding | `main_e857da1` | `SingleInitialPaint` | INVARIANT | **FAIL** | 2 | 2 |
| ElementBinding | `main_e857da1` | `NoStaleBranchPaints` | INVARIANT | **FAIL** | 10 | 10 |
| ElementBinding | `main_a2af28f` | `TypeOK` | INVARIANT | **PASS** | 11 | 11 |
| ElementBinding | `main_a2af28f` | `SingleInitialPaint` | INVARIANT | **FAIL** | 2 | 2 |
| ElementBinding | `main_a2af28f` | `NoStaleBranchPaints` | INVARIANT | **PASS** | 11 | 11 |
| ElementBinding | `fixed_pr108` | `SingleInitialPaint` | INVARIANT | **PASS** | 11 | 11 |
| ElementBinding | `fixed_pr108` | `NoStaleBranchPaints` | INVARIANT | **PASS** | 11 | 11 |
| StoreCore | `main` | `TypeOK` | INVARIANT | **PASS** | 57127 | 20907 |
| StoreCore | `main` | `NoNotifyAfterUnsub` | INVARIANT | **PASS** | 57127 | 20907 |
| StoreCore | `main` | `CleanFlagsWhenIdle` | INVARIANT | **PASS** | 57127 | 20907 |
| StoreCore | `main` | `NoSpuriousEmptyBatchNotify` | INVARIANT | **PASS** | 57127 | 20907 |
| StoreCore | `main` | `NoNotifyOnThrowingBatch` | INVARIANT | **FAIL** | 11541 | 5530 |
| StoreCore | `main` | `NoNotifyInsideBatch` | INVARIANT | **PASS** | 57127 | 20907 |
| StoreCore | `main` | `LatestStateWhenIdle` | INVARIANT | **PASS** | 57127 | 20907 |
| StoreCore | `main` | `EventuallyBatchCompletes` | PROPERTY | **PASS** | 57127 | 20907 |
| ComputedCore | `main` | `TypeOK` | INVARIANT | **PASS** | 2311 | 930 |
| ComputedCore | `main` | `C1FreshOutsideBatch` | INVARIANT | **PASS** | 2311 | 930 |
| ComputedCore | `main` | `C2FreshOutsideBatch` | INVARIANT | **PASS** | 2311 | 930 |
| ComputedCore | `main` | `C1FreshMidBatch` | INVARIANT | **PASS** | 2311 | 930 |
| ComputedCore | `main` | `BatchSnapshotFresh` | INVARIANT | **PASS** | 2311 | 930 |
| MultiStoreBatch | `main` | `TypeOK` | INVARIANT | **PASS** | 375 | 156 |
| MultiStoreBatch | `main` | `NoStuckQuietFlag` | INVARIANT | **PASS** | 375 | 156 |
| MultiStoreBatch | `main` | `AllStoresNotifiedWhenIdle` | INVARIANT | **PASS** | 375 | 156 |
| MultiStoreBatch | `main` | `NoLeakedCrossStoreBatch` | INVARIANT | **PASS** | 375 | 156 |
| MultiStoreBatch | `fixed` | `TypeOK` | INVARIANT | **PASS** | 375 | 156 |
| MultiStoreBatch | `fixed` | `NoStuckQuietFlag` | INVARIANT | **PASS** | 375 | 156 |
| MultiStoreBatch | `fixed` | `AllStoresNotifiedWhenIdle` | INVARIANT | **PASS** | 375 | 156 |
| MultiStoreBatch | `fixed` | `NoLeakedCrossStoreBatch` | INVARIANT | **PASS** | 375 | 156 |
| MultiStoreBatch | `main_7c170c46` | `TypeOK` | INVARIANT | **PASS** | 407 | 177 |
| MultiStoreBatch | `main_7c170c46` | `NoStuckQuietFlag` | INVARIANT | **PASS** | 407 | 177 |
| MultiStoreBatch | `main_7c170c46` | `AllStoresNotifiedWhenIdle` | INVARIANT | **PASS** | 407 | 177 |
| MultiStoreBatch | `main_7c170c46` | `NoLeakedCrossStoreBatch` | INVARIANT | **FAIL** | 149 | 87 |
| NestedAndNotify | `main` | `TypeOK` | INVARIANT | **PASS** | 632 | 285 |
| NestedAndNotify | `main` | `WholeStoreNotifiedOnNestedWrite` | INVARIANT | **PASS** | 632 | 285 |
| NestedAndNotify | `main` | `BatchCoalescesToSingleNotify` | INVARIANT | **PASS** | 632 | 285 |
| NestedAndNotify | `main` | `SetStateNotifiesAfterNestedWrite` | INVARIANT | **PASS** | 632 | 285 |
| NestedAndNotify | `main` | `AtMostOneNotifyPerWrite` | INVARIANT | **PASS** | 632 | 285 |
| DynamicDeps | `main` | `TypeOK` | INVARIANT | **PASS** | 229 | 64 |
| DynamicDeps | `main` | `ConditionalDepNotifiesAfterBranchFlip` | INVARIANT | **PASS** | 229 | 64 |
| DynamicDeps | `main` | `NewKeyNotifiesSubscriber` | INVARIANT | **PASS** | 229 | 64 |
| DynamicDeps | `main` | `NoLeakedTrackingAfterThrow` | INVARIANT | **PASS** | 229 | 64 |
| ComputedEdgeCases | `main` | `TypeOK` | INVARIANT | **PASS** | 228 | 109 |
| ComputedEdgeCases | `main` | `ArrayLengthComputedFresh` | INVARIANT | **PASS** | 228 | 109 |
| ComputedEdgeCases | `main` | `NestedComputedReplaceFresh` | INVARIANT | **PASS** | 228 | 109 |
| ComputedEdgeCases | `main` | `DeleteRefreshesComputed` | INVARIANT | **PASS** | 228 | 109 |
| StoreCore | `main_9ebb8751` | `TypeOK` | INVARIANT | **PASS** | 56937 | 20653 |
| StoreCore | `main_9ebb8751` | `NoSpuriousEmptyBatchNotify` | INVARIANT | **FAIL** | 1732 | 1178 |
| StoreCore | `main_97921d84` | `TypeOK` | INVARIANT | **PASS** | 56507 | 20260 |
| StoreCore | `main_97921d84` | `NoNotifyInsideBatch` | INVARIANT | **FAIL** | 1507 | 1061 |
| StoreCore | `main_97921d84` | `NoSpuriousEmptyBatchNotify` | INVARIANT | **FAIL** | 1486 | 1025 |
| MultiStoreBatch | `main_97921d84` | `TypeOK` | INVARIANT | **PASS** | 399 | 199 |
| MultiStoreBatch | `main_97921d84` | `NoStuckQuietFlag` | INVARIANT | **FAIL** | 289 | 152 |
| MultiStoreBatch | `main_97921d84` | `AllStoresNotifiedWhenIdle` | INVARIANT | **FAIL** | 399 | 199 |
| DynamicDeps | `main_97921d84` | `TypeOK` | INVARIANT | **PASS** | 253 | 76 |
| DynamicDeps | `main_97921d84` | `NewKeyNotifiesSubscriber` | INVARIANT | **FAIL** | 141 | 55 |
| StoreCore | `main_40597ec` | `TypeOK` | INVARIANT | **PASS** | 56507 | 20260 |
| StoreCore | `main_40597ec` | `NoNotifyAfterUnsub` | INVARIANT | **PASS** | 56507 | 20260 |
| StoreCore | `main_40597ec` | `CleanFlagsWhenIdle` | INVARIANT | **PASS** | 56507 | 20260 |
| StoreCore | `main_40597ec` | `NoSpuriousEmptyBatchNotify` | INVARIANT | **FAIL** | 1434 | 992 |
| StoreCore | `main_40597ec` | `NoNotifyOnThrowingBatch` | INVARIANT | **FAIL** | 1517 | 1051 |
| StoreCore | `main_40597ec` | `NoNotifyInsideBatch` | INVARIANT | **FAIL** | 1546 | 1047 |
| StoreCore | `main_40597ec` | `LatestStateWhenIdle` | INVARIANT | **PASS** | 56507 | 20260 |
| StoreCore | `main_40597ec` | `EventuallyBatchCompletes` | PROPERTY | **PASS** | 56507 | 20260 |
| MultiStoreBatch | `main_40597ec` | `TypeOK` | INVARIANT | **PASS** | 549 | 261 |
| MultiStoreBatch | `main_40597ec` | `NoStuckQuietFlag` | INVARIANT | **FAIL** | 317 | 171 |
| MultiStoreBatch | `main_40597ec` | `AllStoresNotifiedWhenIdle` | INVARIANT | **FAIL** | 548 | 261 |
| ComputedEdgeCases | `main_f4c60f9` | `TypeOK` | INVARIANT | **PASS** | 243 | 124 |
| ComputedEdgeCases | `main_f4c60f9` | `ArrayLengthComputedFresh` | INVARIANT | **FAIL** | 94 | 74 |
| ComputedEdgeCases | `main_f4c60f9` | `NestedComputedReplaceFresh` | INVARIANT | **FAIL** | 25 | 23 |
| ComputedEdgeCases | `main_f4c60f9` | `DeleteRefreshesComputed` | INVARIANT | **PASS** | 243 | 124 |
| ElementBinding | `main` | `TypeOK` | INVARIANT | **PASS** | 11 | 11 |
| ElementBinding | `main` | `SingleInitialPaint` | INVARIANT | **PASS** | 11 | 11 |
| ElementBinding | `main` | `NoStaleBranchPaints` | INVARIANT | **PASS** | 11 | 11 |
| HistoryCore | `v610` | `TypeOK` | INVARIANT | **PASS** | 40719 | 8012 |
| HistoryCore | `v610` | `StateMatchesCurrentEntry` | INVARIANT | **PASS** | 40719 | 8012 |
| HistoryCore | `v610` | `DeletedComputedNotResurrected` | INVARIANT | **PASS** | 40719 | 8012 |
| HistoryCore | `v610` | `AddedFunctionSurvivesTravel` | INVARIANT | **PASS** | 40719 | 8012 |
| HistoryCore | `v610` | `ComputedMatchesHistoryPosition` | INVARIANT | **PASS** | 40719 | 8012 |
| HistoryCore | `v610` | `RecordingConsistent` | INVARIANT | **PASS** | 40719 | 8012 |
| HistoryCore | `v610` | `ThrottleCoalescesWrites` | INVARIANT | **PASS** | 40719 | 8012 |
| HistoryCore | `v600` | `TypeOK` | INVARIANT | **PASS** | 40719 | 8015 |
| HistoryCore | `v600` | `StateMatchesCurrentEntry` | INVARIANT | **PASS** | 40719 | 8015 |
| HistoryCore | `v600` | `DeletedComputedNotResurrected` | INVARIANT | **FAIL** | 32833 | 6807 |
| HistoryCore | `v600` | `AddedFunctionSurvivesTravel` | INVARIANT | **PASS** | 40719 | 8015 |
| HistoryCore | `v600` | `ComputedMatchesHistoryPosition` | INVARIANT | **FAIL** | 32153 | 6773 |
| HistoryCore | `v600` | `RecordingConsistent` | INVARIANT | **PASS** | 40719 | 8015 |
| HistoryCore | `v600` | `ThrottleCoalescesWrites` | INVARIANT | **PASS** | 40719 | 8015 |
| HistoryCore | `pr650a` | `TypeOK` | INVARIANT | **PASS** | 40890 | 8129 |
| HistoryCore | `pr650a` | `StateMatchesCurrentEntry` | INVARIANT | **PASS** | 40890 | 8129 |
| HistoryCore | `pr650a` | `DeletedComputedNotResurrected` | INVARIANT | **PASS** | 40890 | 8129 |
| HistoryCore | `pr650a` | `AddedFunctionSurvivesTravel` | INVARIANT | **FAIL** | 9641 | 2470 |
| HistoryCore | `pr650a` | `ComputedMatchesHistoryPosition` | INVARIANT | **FAIL** | 8844 | 2227 |
| HistoryCore | `pr650a` | `RecordingConsistent` | INVARIANT | **PASS** | 40890 | 8129 |
| HistoryCore | `pr650a` | `ThrottleCoalescesWrites` | INVARIANT | **PASS** | 40890 | 8129 |
| HistoryCore | `v610_throttle100` | `TypeOK` | INVARIANT | **PASS** | 53512 | 10669 |
| HistoryCore | `v610_throttle100` | `StateMatchesCurrentEntry` | INVARIANT | **PASS** | 53512 | 10669 |
| HistoryCore | `v610_throttle100` | `DeletedComputedNotResurrected` | INVARIANT | **PASS** | 53512 | 10669 |
| HistoryCore | `v610_throttle100` | `AddedFunctionSurvivesTravel` | INVARIANT | **PASS** | 53512 | 10669 |
| HistoryCore | `v610_throttle100` | `ComputedMatchesHistoryPosition` | INVARIANT | **PASS** | 53512 | 10669 |
| HistoryCore | `v610_throttle100` | `RecordingConsistent` | INVARIANT | **PASS** | 53512 | 10669 |
| HistoryCore | `v610_throttle100` | `ThrottleCoalescesWrites` | INVARIANT | **PASS** | 53512 | 10669 |
| HistoryCore | `v600_throttle100` | `TypeOK` | INVARIANT | **PASS** | 53512 | 10672 |
| HistoryCore | `v600_throttle100` | `StateMatchesCurrentEntry` | INVARIANT | **PASS** | 53512 | 10672 |
| HistoryCore | `v600_throttle100` | `DeletedComputedNotResurrected` | INVARIANT | **FAIL** | 34410 | 7384 |
| HistoryCore | `v600_throttle100` | `AddedFunctionSurvivesTravel` | INVARIANT | **PASS** | 53512 | 10672 |
| HistoryCore | `v600_throttle100` | `ComputedMatchesHistoryPosition` | INVARIANT | **FAIL** | 45926 | 9457 |
| HistoryCore | `v600_throttle100` | `RecordingConsistent` | INVARIANT | **PASS** | 53512 | 10672 |
| HistoryCore | `v600_throttle100` | `ThrottleCoalescesWrites` | INVARIANT | **PASS** | 53512 | 10672 |
| HistoryCore | `pr650a_throttle100` | `TypeOK` | INVARIANT | **PASS** | 53692 | 10795 |
| HistoryCore | `pr650a_throttle100` | `StateMatchesCurrentEntry` | INVARIANT | **PASS** | 53692 | 10795 |
| HistoryCore | `pr650a_throttle100` | `DeletedComputedNotResurrected` | INVARIANT | **PASS** | 53692 | 10795 |
| HistoryCore | `pr650a_throttle100` | `AddedFunctionSurvivesTravel` | INVARIANT | **FAIL** | 11006 | 2855 |
| HistoryCore | `pr650a_throttle100` | `ComputedMatchesHistoryPosition` | INVARIANT | **FAIL** | 11025 | 2850 |
| HistoryCore | `pr650a_throttle100` | `RecordingConsistent` | INVARIANT | **PASS** | 53692 | 10795 |
| HistoryCore | `pr650a_throttle100` | `ThrottleCoalescesWrites` | INVARIANT | **PASS** | 53692 | 10795 |
| HistoryCore | `v610_inactive` | `TypeOK` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v610_inactive` | `StateMatchesCurrentEntry` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v610_inactive` | `DeletedComputedNotResurrected` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v610_inactive` | `AddedFunctionSurvivesTravel` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v610_inactive` | `ComputedMatchesHistoryPosition` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v610_inactive` | `RecordingConsistent` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v610_inactive` | `ThrottleCoalescesWrites` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v600_inactive` | `TypeOK` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v600_inactive` | `StateMatchesCurrentEntry` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v600_inactive` | `DeletedComputedNotResurrected` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v600_inactive` | `AddedFunctionSurvivesTravel` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v600_inactive` | `ComputedMatchesHistoryPosition` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v600_inactive` | `RecordingConsistent` | INVARIANT | **PASS** | 12358 | 1525 |
| HistoryCore | `v600_inactive` | `ThrottleCoalescesWrites` | INVARIANT | **PASS** | 12358 | 1525 |

## Pinned Specification Hashes (SHA-256)

| File | SHA-256 |
|---|---|
| `tla/StoreCore.tla` | `ebe9f7bc8103493c45ab4117a768b79e867f1cacd8f26df44c0d08bbf54841f7` |
| `tla/StoreCore.cfg` | `b2d9eaa71bceb3f29d6d2c5b8aa618832b120f4f835d94af479029e98ecf64ae` |
| `tla/ComputedCore.tla` | `6bd0f3d0a8e802afe512d72eddec286baa66b765b80d3dc82202007d4c85191e` |
| `tla/ComputedCore.cfg` | `c88502604682bbd06abfb5bf9a65b92795052c5a69506d32d67805ec6755de55` |
| `tla/MultiStoreBatch.tla` | `b493b6abc492498bf880e610da3dbf4a9dbb2f2cf7224e36ed60532290e45917` |
| `tla/MultiStoreBatch.cfg` | `6df4cdfba4b6b31d1fae429e8fdb62fb1f31da0358a9e944d4a6345403f0a7e2` |
| `tla/NestedAndNotify.tla` | `1413766ed64744832528a969a2e5f7fb41f97d62002e3201a05a1c47ca4dcc63` |
| `tla/NestedAndNotify.cfg` | `5494416e7602eaf08655bde43864bf2efa2a47956dbbd0f03474bfb1e0956990` |
| `tla/DynamicDeps.tla` | `ffcd4fd2d44c45e9730f66e115eb218a672f83c2f8488c4659640eb4c53cb8af` |
| `tla/DynamicDeps.cfg` | `43758d4f03713425f32a475595d0605253a822a1e5be603abed50209221dbb3c` |
| `tla/ComputedEdgeCases.tla` | `6d0f237895b4cd1a29349293b161862489a3f0509143df16204b84e2f022cf66` |
| `tla/ComputedEdgeCases.cfg` | `ea2435899a5870e6311d2f3ea55a5e271d7c64891279d21b654e6e8198bde5d1` |
| `tla/ElementBinding.tla` | `be8f6171440ea8714c9f7cb503a1ca37aabb72464505c88a679c8c45d8c40705` |
| `tla/ElementBinding.cfg` | `ea2435899a5870e6311d2f3ea55a5e271d7c64891279d21b654e6e8198bde5d1` |
| `tla/StoreCoreTrace.tla` | `858b9e9559da9c544a856eb6d3bf288cabb08c0c56fd28d0772154535c79fcfe` |
| `tla/ComputedCoreTrace.tla` | `2cd0f491f81c8ee0dea83ac717f93e1fc5d3878692af41c7d10c6daba775cf7e` |
| `tla/MultiStoreBatchTrace.tla` | `ae041b7c633859f42ca9138ce33d2f50626cc1db2fdcea54c974baf064b8d3af` |
| `tla/HistoryCore.tla` | `f67117ed95fb54bcaa4a516b5a020578268d4e8b280c5a832f1315e5165f189c` |
| `tla/HistoryCore.cfg` | `ba2bc669dbc6190e4581a3759aaffcb3a35baa22c56d43e4886d4554fac2efa7` |
| `tla/HistoryCorePr650a.cfg` | `7bacefecc0771dcbe028ffbf80b548f293796878f9784372d572619e518eda59` |
| `tla/HistoryCoreV600.cfg` | `88211b70842bb9c0a712662599dd897620d568b734510274e09353d0663a06b2` |
| `tla/HistoryCoreTrace.tla` | `4bc0f45f7c463780619b829947b927d2d39c71578ef19cefc4f989a672f7e46c` |

## Update at 795fe5753 (`jods@7.0.0`, tag `v7.0.0`, PR #770)

- **Pinned release:** `jods@7.0.0` (`795fe5753f573a3cdbe03db1802c6c3251fc431d`, tag `v7.0.0`, Release PR #771, Jods 7.0 PR #770 `77c56107a`). Previous release `jods@6.3.1` (`87869954c`) was never pinned on `main` (PR #769 closed as superseded); the last release pin merged on `main` was `jods@6.3.0` (`de73658a3`, PR #756).
- **Model honesty & limits:** The eight core TLA+ models (`StoreCore`, `ComputedCore`, `MultiStoreBatch`, `NestedAndNotify`, `DynamicDeps`, `ComputedEdgeCases`, `ElementBinding`, `HistoryCore`) were not rewritten for 7.0. TLC results below prove properties of those abstract models within their bounds; `trace-validator.mjs` and `property-tests.mjs` tie them to the real 7.0 build. Unmodelled 7.0 behaviors include microtask coalescing of multiple outside-batch writes within one tick, `Turn`-class multi-object and `G.out` server-write filtering in `src/history/core.ts`, and the later `jods/live` retention refinements (`eb6c33c37`, `7f212f3aa`, `e982c7990`, `c870fd0d6`).

## Checker Results at 795fe5753 (`jods@7.0.0`)

Run sequentially with TLC 1.7.4 (`tla2tools.jar`) against `jods@7.0.0` (`795fe5753`):

- **Core TLC (`checkers/run-all.mjs`):** 174 checks (126 pass, 48 expected counterexamples), exit 0.
- **Trace validation (`checkers/trace-validator.mjs`):** 35/35 active traces admitted (152 total JS transitions, 0 diverged, 0 errors; 2 retired: `M2`, `M3`), exit 0.
- **Property-based tests (`checkers/property-tests.mjs`):** 25/27 active pass, 2 expected fails (`PBT-H3`, `PBT-H4`; 200 runs each, 0 errors; 1 retired: `PBT-7`; `PBT-11` removed), exit 0.
- **Core bug reproductions (`checkers/repro-bugs.mjs`):** 1/19 active reproduced (`CE-7` documented behavior; 1 retired: `CE-10`; 0 errors), exit 0.
- **History bug reproductions (`checkers/repro-history.mjs`):** 2/14 reproduced (`HIST-2`, `HIST-6` intentional `stays()` design; 2 controls; 0 errors), exit 0.
- **Protocol suite (`protocols/checkers/all.mjs --self-test`):** 3/3 active suites pass (TLC `run.mjs`, `replay-core` + self-test, `random-stream`; 4 6.x sync build suites skipped because 7.0 does not build `dist/sync.js`; persist suites retired), exit 0.
- **Live protocol (`live/run.mjs`):** 12/12 configurations matched expected result, exit 0.

## Changes from de73658a3 to 795fe5753 (`jods@7.0.0`)

- **Core engine & lifecycle:** `src/core/store/engine.ts` (656 -> 589 lines) delivers outside-batch writes via microtask `due()`/`flush()` (211-257); public `store.subscribe()`/`getState()` and `skipInitialCall` removed (`aada4959f`) in favor of `onUpdate()` (`src/life-cycle/on-update.tsx`, 17 -> 10 lines) and `json()` (`src/json/index.ts`, 134 -> 135 lines).
- **Batching:** `src/batch/index.ts` (48 -> 37 lines) replaced per-store `batch(store, fn)` with a single global `batch(fn)` depth counter (`ea7d2abdf`), retiring `M2` and `M3`.
- **History:** `src/history/core.ts` (205 -> 296 lines) refactored step recording into class `Turn` (48-145), committing turns on engine `flush()` via `g.h` and filtering outside/server writes via `G.out` (206-210).
- **Element & diff:** `src/element/index.ts` (441 -> 361 lines) and `src/diff/walk.ts` (90 -> 85 lines) simplified; line refs remapped.
- **Persist/sync removal & jods/live:** `jods/persist` and `jods/sync` removed (`c056e2522`, PR #770) and replaced by `jods/live` (`src/live/`, modeled in `formal/live/`).
- **Checker port, runners & CI:** Commit `e35243bc6` ported the four core JS checkers to 7.0 and made them exit 1 on throw/mismatch; `run-all.mjs` and `trace-validator.mjs` support TLC 1.7.4 (`-noGenerateSpecTE` fallback) and nonzero exit on TLC start errors; the four core JS checkers now run in `.github/workflows/formal-protocols.yml`.
## Checker Results at de73658a3 (`jods@6.3.0`)

- **TLC (`checkers/run-all.mjs`):** **174 checks** (**126 pass**, **48 expected counterexamples**) across all 8 specs (`HistoryCore` default mode `v610` passes 7/7 in base, `throttle100`, and `inactive`; historical `v600` and `pr650a` retain their expected counterexamples).
- **Trace validation (`checkers/trace-validator.mjs`):** **37/37 traces admitted** (162 total JS transitions), **0 diverged**.
- **Property-based tests (`checkers/property-tests.mjs`):** **27/29 pass**, 2 expected failures (`PBT-H3`, `PBT-H4`; 200 runs each, reflecting intentional 6.0 `stays()` design).
- **Bug reproductions (`checkers/repro-bugs.mjs`):** **1/20 reproduced** (only `CE-7`, documented behaviour).
- **History reproductions (`checkers/repro-history.mjs`):** **2/14 reproduced** (`HIST-2`, `HIST-6`, both intentional 6.0 `stays()` design; 2 controls).
- **Protocol models (`formal/protocols/`):** `formal/protocols/checkers/all.mjs --self-test` passes **11/11** suites (**80/80** TLC checks, 6/6 `tlc-parser.test.mjs` parser tests) on `de73658a3`; `persist-8` reports `NOT REPRODUCED`.

## Changes from f2ed94d8c to de73658a3 (`jods@6.3.0`)

- `src/persist/` (PR #739 `5a4381c14`, `jods@6.3.0`): adds `onSave` after successful writes (throwing `onSave` is caught and logged so it does not trigger `onError`) and adds a 200 ms second look after bfcache `pageshow` (`src/persist/core.ts` 230 -> 245, `indexeddb.ts` 247 -> 267, `local.ts` 248 -> 257, `session.ts` 107 -> 139, `storage.ts` 309 -> 326, `types.ts` 84 -> 91, `web-storage.ts` 65 -> 70). None of `PersistTabs.tla`, `PersistSync.tla`, `PersistVersions.tla`, or their replay harnesses model `onSave` or `pageshow`/bfcache (and `session.ts`/`indexeddb.ts` are unmodeled), so no protocol model rule or tracked bug status changes.
- Zero changes in `src/core/`, `src/history/`, `src/batch/`, `src/computed/`, `src/element/`, `src/json/`, `src/sync/`, or `src/list/`.

## Checker Results at f2ed94d8c (`jods@6.2.7`)

- **TLC (`checkers/run-all.mjs`):** **174 checks** (**126 pass**, **48 expected counterexamples**) across all 8 specs (`HistoryCore` default mode `v610` passes 7/7 in base, `throttle100`, and `inactive`; historical `v600` and `pr650a` retain their expected counterexamples).
- **Trace validation (`checkers/trace-validator.mjs`):** **37/37 traces admitted** (162 total JS transitions), **0 diverged**.
- **Property-based tests (`checkers/property-tests.mjs`):** **27/29 pass**, 2 expected failures (`PBT-H3`, `PBT-H4`; 200 runs each, reflecting intentional 6.0 `stays()` design).
- **Bug reproductions (`checkers/repro-bugs.mjs`):** **1/20 reproduced** (only `CE-7`, documented behaviour).
- **History reproductions (`checkers/repro-history.mjs`):** **2/14 reproduced** (`HIST-2`, `HIST-6`, both intentional 6.0 `stays()` design; 2 controls).
- **Protocol models (`formal/protocols/`):** `formal/protocols/checkers/all.mjs --self-test` passes **11/11** suites (**80/80** TLC checks, 6/6 `tlc-parser.test.mjs` parser tests) on `f2ed94d8c`; `persist-8` reports `NOT REPRODUCED`.

## Changes from 8c4d83ea to f2ed94d8c (`jods@6.2.7`)

- `src/core/store/engine.ts` (PR #709 `7e4e18161` and PR #711 `d90710d47`, 656 lines unchanged): PR #709 updates the `G.copies` invalidation hook inside `wake()` at line 248 (`copy.old = (copy.of || copy).old = 1`) so mutating a `json()` copy placed into a store invalidates the cached copy. PR #711 updates array mutator return wrapping at line 416 (`return this.s.wrap(out)`) and adds a `nodeOf(o) !== undefined` guard in `s.wrap()` at line 557 so rows returned by `pop()`, `shift()`, and `splice()` stay live store nodes. Zero line shifts in `engine.ts`; no TLA+ transition rule or invariant changes.
- `src/json/index.ts` (PR #709 `7e4e18161`, 127 -> 134 lines): tracks `Mark` (`by`/`of`) on returned copies so `json()` invalidates cached copies mutated after being placed into a store. Outside `formal/tla/` scope; `CORE-074`..`CORE-076` line ranges refreshed (`clean` 24-32, `json` 37-61, `copy` 64-134).
- `src/persist/local.ts` (247 -> 248 lines) and `src/persist/session.ts` (108 -> 107 lines) (PR #702 `47af40201`, `jods@6.2.3`): guards `localStorage` / `sessionStorage` access behind `window &&` so persistence is a no-op on servers including Node 25, and cleans up listener/unsubscribe wiring in `session.ts`. PR #702 also added `globalThis.window = globalThis` to the 5 `formal/protocols/checkers/` harnesses. No protocol invariant or tracked bug status changes.
- `src/html/hydrate.ts` (PR #699 `fdd524cbe`, `jods@6.2.2`, 162 lines) and `src/html/runtime.ts` (PR #708 `149845926`, PR #713 `6164e3963`, PR #715 `5a9f83394`, PR #717 `16645998b`, 381 lines): SSR hydration whitespace handling, `<select>` option syncing, `.innerHTML=` preservation, list interpolation updates, and focused number-input preservation. Outside `formal/tla/` and `formal/protocols/` scope.
- Zero changes in `src/history/`, `src/batch/`, `src/computed/`, `src/element/`, `src/sync/`, or `src/list/`.

## Checker Results at 8c4d83ea (`jods@6.2.1`)

- **TLC (`checkers/run-all.mjs`):** **174 checks** (**126 pass**, **48 expected counterexamples**) across all 8 specs (`HistoryCore` default mode `v610` passes 7/7 in base, `throttle100`, and `inactive`; historical `v600` and `pr650a` retain their expected counterexamples).
- **Trace validation (`checkers/trace-validator.mjs`):** **37/37 traces admitted** (162 total JS transitions), **0 diverged**.
- **Property-based tests (`checkers/property-tests.mjs`):** **27/29 pass**, 2 expected failures (`PBT-H3`, `PBT-H4`; 200 runs each, reflecting intentional 6.0 `stays()` design).
- **Core bug reproductions (`checkers/repro-bugs.mjs`):** **1/20** (`CE-7` documented behavior only; `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain FIXED).
- **History reproductions (`checkers/repro-history.mjs`):** **2/14** (`HIST-2` and `HIST-6` intentional by design; 2 controls).
- **Protocol models (`formal/protocols/`):** `formal/protocols/checkers/all.mjs --self-test` passes **11/11** suites (**80/80** TLC checks, 6/6 `tlc-parser.test.mjs` parser tests) on `8c4d83ea`; `persist-8` reports `NOT REPRODUCED`.

## Changes from 39b5097f to 8c4d83ea (`jods@6.2.1`)

- **`src/core/store/engine.ts` (655 -> 656 lines) & `src/element/index.ts` (PR #682, `a7c7c0c89`):** Keeps user Symbol keys out of reactive tracking (`Log.sy` flag at `engine.ts:9, 420-421, 512, 514` and `element/index.ts:372`; skips `this.k++` on Symbol add/delete at `engine.ts:436, 445`). Well-known `Symbol.*` reads still fall back to whole-store tracking. Shifts `engine.ts` lines `>= 421` by `+1`. All TLA+ models abstract keys over a finite string-key set, so no model rule changes; notes and line refs refreshed.
- **`src/diff/apart.ts` (78 lines), `src/persist/local.ts` (243 -> 247 lines), `src/sync/patch.ts` (194 -> 211 lines), `src/sync/computed.ts` (128 -> 127 lines) (PR #665, `f14e6bb02`):** Separates an object referenced in both a list and another property before conflicting ids are written during persist/sync merge or patch. Does not close any tracked bug in `BUG_COVERAGE`; all 11/11 `formal/protocols/` suites pass.
- **`src/element/hints.ts` (158 -> 252 lines) & `src/element/index.ts` (438 -> 441 lines) (PR #667 `4301b3e1b`, PR #674 `4cca0e335`):** Adds dev-only own-field warning hooks (`beginOwnPaint`/`endOwnPaint` guarded by `process.env.NODE_ENV !== "production"` at `element/index.ts:368, 394`, shifting `_paint` to `356-405`). Outside `ElementBinding.tla` reactive-core scope; line refs refreshed.
- **Unchanged modules:** Zero changes in `src/history/`, `src/batch/`, or `src/computed/`. Framework changes in `src/frameworks/` (PR #682) are outside `formal/tla/` scope.

## Checker Results at 39b5097f (`jods@6.2.0`)

- **TLC (`checkers/run-all.mjs`):** **174 checks (126 pass, 48 expected counterexamples)** across all 8 specs (identical matrix to `68e2f9654`; `HistoryCore.tla` default mode `v610` passes 7/7 in base, `throttle100`, and `inactive` configs).
- **Trace validation (`checkers/trace-validator.mjs`):** **37/37 traces admitted** (162 total JS transitions), **0 diverged** (12/12 `StoreCore`, 6/6 `ComputedCore`, 5/5 `MultiStoreBatch`, and 14/14 `HistoryCore` against default mode `v610`).
- **Property-based tests (`checkers/property-tests.mjs`):** **27/29 pass**, 2 expected failures (`PBT-H3`, `PBT-H4`; 200 runs each, reflecting intentional 6.0 `stays()` design).
- **Core reproductions (`checkers/repro-bugs.mjs`):** **1/20 reproduce**: only `CE-7` (documented behavior). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain FIXED.
- **History reproductions (`checkers/repro-history.mjs`):** **2/14 reproduce** (including controls HIST-C1 and HIST-C2 in the 14): `HIST-3` (issue #649) remains FIXED (`NOT_REPRO`), inverse control `HIST-3b` is `NOT_REPRO`, and `HIST-2` and `HIST-6` remain intentional `stays()` design (`src/history/core.ts:13-14,158`).
- **Protocol models (`formal/protocols/`):** `formal/protocols/checkers/all.mjs --self-test` passes **11/11** suites (**80/80** TLC checks, 6/6 `tlc-parser.test.mjs` parser tests) on `39b5097f`; `persist-8` reports `NOT REPRODUCED` (fixed in `jods@6.2.0` by PR #662).

## Changes from 68e2f9654 to 39b5097f (`jods@6.2.0`)

- **`src/persist/` (PR #662, `53bb062bb`, fixes #317 / `persist-8`):** `jods/persist`, `jods/persist/local`, and `jods/persist/indexeddb` keep the first unusable-data backup in `<key>.backup` and write the latest different one to `<key>.backup2`, and `clearPersisted()` clears both (`src/persist/storage.ts:196-212,223-238` [309 lines], `src/persist/core.ts:188` [230 lines], `src/persist/local.ts:19-20,192-193` [243 lines], `src/persist/indexeddb.ts:167-169` [247 lines]). `persist-8` is now **FIXED in `jods@6.2.0`** (promoted from unreleased). `PersistVersions.tla` still models only the first backup, not `.backup2`, so row `V2` remains a documented limit.
- **`src/frameworks/` (PR #654 `ba34e9a5e`, PR #664 `a4cb13c77`):** Nested-read parity and fine-grained Preact for `useJods`, plus TypeScript typing for `getState()`. Outside `formal/tla/` reactive-core scope.
- **Reactive core, history, element, sync, list:** Zero changes in `src/core`, `src/computed`, `src/batch`, `src/history`, `src/element`, `src/sync`, or `src/list`.
- **Formal docs (#655, #657, #658, and 4 review fixes folded here):** Refreshed all live line references to `39b5097f`, fixed `PR107-P17` `source` lines in `coverage.json`, corrected 4 of the 9 removed core items to their actual 4.x removal PRs (#327, #286, #459), repointed `CORE-020` from deleted `get.ts` to `engine.ts`, and fixed off-by-1 line counts (`engine.ts` 652 at 6.0.0 / 655 at 6.1.0-6.2.0, `history/core.ts` 202 / 205, `element/index.ts` 438).

## Checker Results at 68e2f9654 (`jods@6.1.0`)

- **TLC (`checkers/run-all.mjs`):** **174 checks (126 pass, 48 expected counterexamples)** across all 8 specs (`HistoryCore.tla` default mode `v610` encodes the exact released PR #650 rule and passes 7/7 in base, `throttle100`, and `inactive` configs; historical `v600` and `pr650a` retain their expected 2 counterexamples each in base and `throttle100`). State counts for 8 failing historical checks can vary between runs because TLC uses parallel workers (`-workers auto`) and stops after finding a counterexample; pass/fail results remain the same.
- **Trace validation (`checkers/trace-validator.mjs`):** **37/37 traces admitted** (162 total JS transitions), **0 diverged** (12/12 `StoreCore`, 6/6 `ComputedCore`, 5/5 `MultiStoreBatch`, and 14/14 `HistoryCore` against default mode `v610`; trace `H8` confirms `travelTo(2)` lands on index 2 with the deleted computed staying deleted).
- **Property-based tests (`checkers/property-tests.mjs`):** **27/29 pass**, 2 expected failures (`PBT-H3`, `PBT-H4`; 200 runs each, reflecting intentional 6.0 `stays()` design).
- **Core reproductions (`checkers/repro-bugs.mjs`):** **1/20 reproduce**: only `CE-7` (documented behavior). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain FIXED.
- **History reproductions (`checkers/repro-history.mjs`):** **2/14 reproduce** (including controls HIST-C1 and HIST-C2 in the 14; down from 3/14 at `e434023bb`): **`HIST-3` (issue #649) is FIXED in PR #650** (`NOT_REPRO`), inverse control `HIST-3b` is `NOT_REPRO`, and `HIST-2` and `HIST-6` remain intentional `stays()` design (`src/history/core.ts:13-14,158`).
- **Protocol models (`formal/protocols/`):** `formal/protocols/checkers/all.mjs --self-test` passes **11/11** suites (**80/80** TLC checks, 6/6 `tlc-parser.test.mjs` parser tests) on `68e2f9654`.

## Changes from e434023bb to 68e2f9654 (`jods@6.1.0`)

- **`src/history/core.ts` (202 -> 205 lines, PR #650, `7ffe91858`, fixes #649 / `HIST-3`):** Each `Step` records `had[2] = Object.keys(was)` once in `note()` (line 101), preserved across `join()` (103-106) and `go()` swaps (154). `go()` (line 158) guards `stays()` with `back || k in was || !had[2]?.includes(k)`, and `differ()` (line 20) adds `!(k in a) && step?.get(b)?.[2]?.includes(k)`. `HistoryCore.tla` updated so default mode `v610` (`tla/HistoryCore.cfg`) encodes this exact rule (including `undo` after `destroy()`), with `v600` (`tla/HistoryCoreV600.cfg`) and `pr650a` (`tla/HistoryCorePr650a.cfg`) retained as historical modes.
- **`src/element/ancestor.ts` (18 -> 47 lines, PR #644, `108a4444e`):** `ancestor()` now throws by default when no matching ancestor is found, with `{ optional: true }` returning `null`. Outside `ElementBinding.tla` reactive-core scope (documented as unmodelled in `ElementBinding.tla` header and coverage docs).
- **`src/core/store/engine.ts` (652 -> 655 lines, PR #607, `3e674ba01`):** `api.subscribe()` attaches `off[Symbol.dispose] = off` (lines 531-534) for TC39 Explicit Resource Management (`using stop = store.subscribe(...)`). Subscription teardown semantics (`stop(w)`) are unchanged; lines after 530 shifted by +3 (`assign` 538-549, `createStore` 551-571, `computed` 573-655, `c.h` 624). PR #607 and PR #609 (`aa2be84c6`) also updated `src/frameworks/react/useJods.ts` and `src/utils/reactUtils.ts` (React 18 `useSyncExternalStore` and fine-grained `useJods`), which are outside `formal/tla/` scope.
- **Formal tooling (`#648`, `#651`, `#652`):** Already merged and contained in `68e2f9654` (including `formal/protocols/checkers/tlc.mjs` temporal-message parser fix and `tlc-parser.test.mjs`).

## Checker Results at e434023bb (`jods@6.0.0`)

- **TLC (`checkers/run-all.mjs`):** **174 checks (126 pass, 48 expected counterexamples)** across all 8 specs (all 8 specs match 6.0.0 semantically; `HistoryCore.tla` re-modeled for 6.0 change-based undo with 56 checks across `v600`, `pr650a`, and `perStepDeleted`: 48 pass, 8 expected CEs; `perStepDeleted` passes 7/7 in normal, throttled, and inactive configs).
- **Trace validation (`checkers/trace-validator.mjs`):** **37/37 traces admitted** (162 total JS transitions), **0 diverged** (12/12 `StoreCore`, 6/6 `ComputedCore`, 5/5 `MultiStoreBatch`, and 14/14 `HistoryCore` against `v600`; trace `H8` admits 6.0.0's buggy #649 resurrection and overshoot while `DeletedComputedNotResurrected` flags it).
- **Property-based tests (`checkers/property-tests.mjs`):** **27/29 pass**, 2 expected failures (`PBT-H3`, `PBT-H4`; 200 runs each). Ported off removed `getEntries()`/`getCurrentIndex()` to `length`/`currentIndex`/`travelTo()`/`flush()` and off removed root `diff` to `jods/diff`.
- **Core reproductions (`checkers/repro-bugs.mjs`):** **1/20 reproduce**: only `CE-7` (documented behavior). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain FIXED.
- **History reproductions (`checkers/repro-history.mjs`):** **3/14 reproduce** (+2 controls): `HIST-2` and `HIST-6` (now intentional via `stays()` at `src/history/core.ts:13,151`) plus **issue #649 (`HIST-3` regression)**: redo/forward travel across `delete s.computed` resurrects the deleted computed because `stays(undefined, computedFn)` copies it back into `was` at `src/history/core.ts:13,151` (counterexample in `HistoryCore[v600].DeletedComputedNotResurrected`). Inverse control `HIST-3b` (computed/method added after `undo()` survives `redo()`) is `NOT_REPRO` on 6.0.0 and `REPRODUCED` on PR #650 first attempt (`715b4427`, matching `HistoryCore[pr650a].AddedFunctionSurvivesTravel`).
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore`; `formal/protocols/checkers/all.mjs` passes cleanly on `e434023bb`.

## Changes from 4edf0dba2 to e434023bb (`jods@6.0.0`)

- **`src/core/store/engine.ts` (751 -> 652 lines, PR #598):** `onUpdate()` and `subscribe()` now follow only exact read paths; `Slot` and `deep` were removed and `unseen()` falls back to `whole()` for unread objects. Added `s.h` history hook (`note()`) for PR #639. All 7 non-history TLA+ specs remain valid for 6.0.0 with refreshed line references.
- **`src/history/core.ts` (571 -> 202 lines, PR #639):** Ground-up rewrite to change-based `Step[]` undo with turn-based microtask coalescing (`queueMicrotask(end)`), `flush()`, `length`, `currentIndex`, `travelTo()`, `stays()`, and `join(last)` `throttleMs`; removed `getEntries()`, `getCurrentIndex()`, `back()`, `forward()`, `pulse.ts`, and `snapshot.ts`. `HistoryCore.tla` is re-modeled for 6.0 change-based undo (`v600`, `pr650a`, `perStepDeleted`), `HistoryCoreTrace.tla` and `trace-validator.mjs` use side-effect-free `length`/`currentIndex`/`canUndo`/`canRedo` observations (37/37 admitted), and `repro-history.mjs` and `property-tests.mjs` were ported off `getEntries()` (with `HIST-3b` added for the inverse `stays()` property).
- **Other 6.0.0 changes:** PR #608 dropped root `diff` and `entry.diff`; PR #610 moved persist/sync privacy filters to explicit imports; PR #623 removed `jods/context` and updated `ancestor()` to walk `assignedSlot`; PR #626 compacted `src/element/index.ts` props (489 -> 438 lines); PR #562 fixed sync deleted-item patches; PR #629 fixed list changes during pause; PR #640 removed 11 unused `src/` files.

## Checker Results at 4edf0dba2 (`jods@5.2.1`)

- **TLC (`checkers/run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `c479ad6ff`).
- **Trace validation (`checkers/trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged.
- **Property-based tests (`checkers/property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each).
- **Core reproductions (`checkers/repro-bugs.mjs`):** 1/20 reproduce: only `CE-7` (documented behavior, not a bug). `FV-500-1` remains **FIXED**.
- **History reproductions (`checkers/repro-history.mjs`):** 2/13 reproduce (+2 controls): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:464-493`).
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore` (no `src/sync/` or `src/persist/` changes in `c479ad6ff..4edf0dba2`).

## Changes from c479ad6ff to 4edf0dba2 (`jods@5.2.1`)

- `src/element/index.ts`, `src/element/hints.ts` (PR #614 `44ac0978e`, fix #603): wraps child `ondisconnect` (`329`), `build` (`377`), and `onconnect` (`405`, `411`) in `watch(0, () => ...)` so child lifecycle store reads do not subscribe an enclosing parent `_paint()` watcher (0 line shifts, 517 lines; outside `ElementBinding.tla` single-element abstraction; verified by `child-hook-track.test.ts` 8/8 and `element.test.ts` 101/101). Also moves `fieldsOf` lookup inside `checkForms()` in dev-only `src/element/hints.ts` (129 lines, unmodeled).
- `AGENTS.d.ts`, `src/stream/*`, `src/frameworks/react/debugger/*` (PR #615 `8b889a00f`): adds `jods/html/hydrate` coding-agent entry, CI copy hygiene, docs parity, and MCP export checks, plus em-dash comment/string cleanups (0 line shifts, 0 reactive-core changes, outside `formal/tla/` scope).
- Browser verification (PR #616 `85e52f3d8`): adds Chromium dist verification suite and `verify-jods` skill (no `src/` changes).

## Checker Results at c479ad6ff (`jods@5.2.0`)

- **TLC (`checkers/run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `fea769bcf`).
- **Trace validation (`checkers/trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged.
- **Property-based tests (`checkers/property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each).
- **Core reproductions (`checkers/repro-bugs.mjs`):** 1/20 reproduce: only `CE-7` (documented behavior, not a bug). `FV-500-1` remains **FIXED**.
- **History reproductions (`checkers/repro-history.mjs`):** 2/13 reproduce (+2 controls): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:464-493`).
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore`. Replayed against `c479ad6ff`: `replay-persist-sync.mjs` passes 3/3 scenarios (1787 + 173 + 597 states, 27,095 JS steps) and `random-tabs.mjs --self-test` passes 3600/3600 programs.

## Changes from fea769bcf to c479ad6ff (`jods@5.2.0`)

- `src/core/store/engine.ts`, `src/sync/core.ts`, `src/sync/utils.ts`, `src/persist/local.ts`, `src/persist/web-storage.ts` (PR #595 `0baad6b81`, fix #430): adds `declare y?: number` active `sync()` refcount field on `Node` at `src/core/store/engine.ts:483` (shifting `engine.ts` lines `>= 483` by `+1`, file now 751 lines; zero reactive-core semantic change). `src/sync/core.ts` (497 lines) increments `node.y` on `sync()` and decrements it once on idempotent cleanup; `src/persist/local.ts` (239 lines) skips cross-tab `storage`/`pageshow` takes and post-hydrate merge loops while `store[NODE].y` is truthy. Verified by vitest (`persist-local-sync-flush.test.ts`, `persist-local-sync-tabs.test.ts`), `formal/protocols/checkers/replay-persist-sync.mjs`, `random-tabs.mjs --self-test`, and all 5 formal checkers; all shifted `engine.ts` line references updated across `formal/`.
- `src/diff/index.ts` (PR #593 `8f90fb3c5`, 14 lines): adds optional `jods/diff` subpath entry re-exporting `diff` and `DiffResult` without removing `diff` from `jods`. Outside `formal/tla/` reactive-core scope (unmodeled); `CORE-077` updated to `src/diff/index.ts:1-14`.
- `src/html/index.ts`, `src/html/hydrate.ts`, `src/html/runtime.ts` (PR #596 `a58f1946f`): unifies `jods/html/hydrate` as an SSR-walk adapter on the 5.0 runtime (`src/html/index.ts` 8 lines, `src/html/hydrate.ts` 159 lines, `src/html/runtime.ts` 365 lines). Outside `formal/tla/` reactive-core scope (unmodeled).
- `src/index.dev.ts`, `src/migration-hint.dev.ts` (PR #599 `070cfcb85`, 150 and 336 lines): adds dev-only 5.x migration hint warning when `onUpdate()`/`subscribe()` callbacks rely on whole-store triggers that will become fine-grained in `jods` 6.0. Dev-only wrapper (zero production reactive-core change, 48/48 vitest tests pass); outside `formal/tla/` reactive-core scope (unmodeled).
## Checker Results at fea769bcf (`jods@5.1.0`)

- **TLC (`checkers/run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `6259ec670`).
- **Trace validation (`checkers/trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged.
- **Property-based tests (`checkers/property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each).
- **Core reproductions (`checkers/repro-bugs.mjs`):** 1/20 reproduce: only `CE-7` (documented behavior, not a bug). `FV-500-1` remains **FIXED**.
- **History reproductions (`checkers/repro-history.mjs`):** 2/13 reproduce (+2 controls): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:464-493`).
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore` (left untouched).

## Changes from 6259ec670 to fea769bcf (`jods@5.1.0`)

- `src/core/store/engine.ts` and `src/history/core.ts` (PR #589 `9936b2923`, now 750 and 612 lines): fixes subscriber-churn and store-in-store bugs in `engine.ts`: `again()` (`132-142`) skips duplicate prefix entries and dropped slots so throwing watchers do not grow logs unboundedly; `unseen()` (`147-157`) stops at nested stores via `from.at != null` instead of walking `s.up`; `drop()` (`175-181`) invalidates dropped slots (`v = t = Object`) and bumps `G.gen` so computed values holding a dropped slot recompute and pick up the fresh slot; and `wake()` (`271`) deletes dropped parent slots from `s.up` to prevent inner-store leaks. Also switches six `History` fields in `src/history/core.ts` to `declare private` and moves `hideInternals()` to constructor end (`188`). Audited with targeted stress tests (repeated last-reader drop, 2,000-cycle store-in-store churn, computed `json(inner)` re-entrant write, throwing computed, and `History` hidden keys) plus all 5 formal checkers; zero regressions found and all shifted line references updated across `formal/`.
- `src/context/index.ts` (PR #585 `aeffb6261`, 82 lines): new optional `jods/context` entry exporting W3C `context-request` `provide()` and `consume()` helpers (using `stopImmediatePropagation()` and optional `AbortSignal`). Outside `formal/tla/` reactive-core scope; documented as unmodeled in `COVERAGE.md` and `coverage.json`.
- `src/element/ancestor.ts` and `src/element/index.ts` (PR #586 `f16772d1b`, 18 and 517 lines): adds Shadow-DOM-crossing `ancestor(el, match)` helper re-exported from `jods/element` (`src/element/index.ts:4`). Outside `formal/tla/` reactive-core scope; refreshed shifted `src/element/index.ts` line references across `formal/`.
- `src/html/index.ts`, `src/html/hydrate.ts`, `src/html/runtime.ts` (PR #582 `dfa0c5199`): reverts PR #563 (deletes `client-api.ts` and `client-keys.ts`), restoring the standalone fast comment-free client runtime in `src/html/index.ts` (355 lines) while `src/html/hydrate.ts` (344 lines) uses `src/html/runtime.ts` (623 lines); `src/html/arrange.ts` (48 lines) unchanged. Outside `formal/tla/` reactive-core scope (unmodeled).

## Checker Results at 6259ec670 (`jods@5.0.4`)

- **TLC (`checkers/run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `c3bacb887`).
- **Trace validation (`checkers/trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged.
- **Property-based tests (`checkers/property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each).
- **Core reproductions (`checkers/repro-bugs.mjs`):** 1/20 reproduce: only `CE-7` (documented behavior, not a bug). `FV-500-1` remains **FIXED**.
- **History reproductions (`checkers/repro-history.mjs`):** 2/13 reproduce (+2 controls): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:463-492`).
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore` (left untouched).

## Changes from c3bacb887 to 6259ec670 (`jods@5.0.4`)

- `src/core/store/engine.ts` (PR #572 `98688b7b7`, now 730 lines): adds `Log.x` per-watcher source-to-keys `Map` cache in `noted()` (`engine.ts:298-307`) activated after 32 queries on logs with >33 entries (reset to `0` when `refresh()` appends unseen entries at `226-229`), and broadens `from.ks` key-watcher caching in `tell()` (`313-319`) to cache up to 50 keys unconditionally or when <= half of watchers match (cleared on `on()`, `off()`, and `deleteProperty`). Audited against reactive-core invariants and edge-case stress tests (long-log `Map` promotion/reset, 50-key cache boundary, dynamic dependency flips, batch `Set` keys, and `computed()`/`onUpdate()`); zero regressions found. Refreshed shifted `src/core/store/engine.ts` line references across `formal/`.
- `src/html/runtime.ts`, `src/html/hydrate.ts`, `src/html/index.ts`, `src/html/client-api.ts`, `src/html/client-keys.ts` (PR #563 `ee45c0eac`): unifies the marker template/DOM runtime shared by `jods/html` and `jods/html/hydrate` (`runtime.ts` 618 lines, `hydrate.ts` 346 lines, `index.ts` 19 lines, new `client-api.ts` 83 lines and `client-keys.ts` 88 lines; `arrange.ts` 48 lines unchanged). Outside `formal/tla/` reactive-core scope; documented as unmodeled in `COVERAGE.md` and `coverage.json`.

## Checker Results at c3bacb887 (`jods@5.0.3`)

- **TLC (`checkers/run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `8482c1d9d`).
- **Trace validation (`checkers/trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged.
- **Property-based tests (`checkers/property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each). `PBT-H10` strengthened to also verify `entries`-only `computed()` + subscriber notification on `clear()` (PR #573).
- **Core reproductions (`checkers/repro-bugs.mjs`):** 1/20 reproduce: only `CE-7` (documented behavior, not a bug). `FV-500-1` remains **FIXED**.
- **History reproductions (`checkers/repro-history.mjs`):** 2/13 reproduce (+2 controls): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:463-492`).
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore` (left untouched).

## Changes from 8482c1d9d to c3bacb887 (`jods@5.0.3`)

- `src/history/core.ts` & `src/history/pulse.ts` (PR #565 `62df8b388`): replaced internal `createStore({ n: 0 })` + `computed()` navigation tracking with a lightweight `Pulse` cell (`src/history/pulse.ts:1-68`, keys `0: canUndo`, `1: canRedo`, `2: currentIndex`, `3: entry count`) and dual `live`/`rec` store subscribers (`core.ts:151-186`). Refreshed `src/history/core.ts` line references in `HistoryCore.tla`, `COVERAGE.md`, `coverage.json`, `repro-history.mjs`, and `property-tests.mjs`.
- `src/history/core.ts` (PR #573 `92ff425ff`): `clear()` (`core.ts:571-591`) now increments `this.count++` (line `584`) before `this.bump()` so `entries`-only reactive readers are notified when `clear()` runs. Strengthened `PBT-H10` to test `entries`-only readers across `write`/`undo`/`redo`/`clear`.
- `src/html/arrange.ts`, `src/html/index.ts`, `src/html/hydrate.ts`, `src/html/runtime.ts`, `src/list/index.ts` (PR #570 `3133c25bc`): extracted shared LIS-based DOM row arrangement (`src/html/arrange.ts`, 48 lines) used by both `jods/html` and `jods/list` (`src/list/index.ts`, now 66 lines) to keep the focused row fixed while minimizing DOM moves, plus empty-template anchoring (`src/html/index.ts:176`). Outside `formal/tla/` reactive-core scope; noted as unmodeled in `COVERAGE.md` and `coverage.json`.

## Checker Results at 8482c1d9d (`jods@5.0.2`)

- **TLC (`checkers/run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples). `MultiStoreBatch[main].NoLeakedCrossStoreBatch` now **PASSES** (375 generated / 156 distinct states, `FV-500-1` fixed in PR #559); historical `MultiStoreBatch[main_7c170c46].NoLeakedCrossStoreBatch` preserves the `jods@5.0.1` counterexample (**FAIL**, 149/87 states).
- **Trace validation (`checkers/trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged (trace `M5` updated to verify the `5.0.2` cross-store unwind on throw).
- **Property-based tests (`checkers/property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each). `PBT-17` (`FV-500-1`) now passes 200/200.
- **Core reproductions (`checkers/repro-bugs.mjs`):** 1/20 reproduce: only `CE-7` (documented behavior, not a bug). `FV-500-1` is now **FIXED** in `5.0.2`.
- **History reproductions (`checkers/repro-history.mjs`):** 2/13 reproduce (+2 controls): `HIST-2` and `HIST-6` remain open.
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore` (`random-tabs.mjs --self-test` passes 3600/3600 programs against the PR #564 `src/persist/local.ts` perf refactor).

## Changes from 7c170c466 to 8482c1d9d (`jods@5.0.2`)

- `src/batch/index.ts` (PR #559 `90da6a290`): fixed `FV-500-1` by unwinding every batch frame opened at or above `at` when `batch()` throws (`if (failed) while (batches.length > at) close();` at `src/batch/index.ts:39-40`). `batch()` now spans `src/batch/index.ts:31-48` (module body `8-48`).
- `src/persist/local.ts` (PR #564 `4f47328c1`): added `put()` helper and deferred `clash` calculation to avoid freezing stores with many keys; zero semantic regressions in `replay-persist` or `random-tabs.mjs --self-test`.
- `src/core/store/engine.ts`, `src/diff/walk.ts`, `src/json/index.ts`, `src/life-cycle/on-update.tsx` (PR #558 `16905255c`): setter-only descriptor guard (`engine.ts:508`), NaN equality and `Object.hasOwn` (`diff/walk.ts:25,30,85`, file now 91 lines), null/proxy guard in `json()` (`json/index.ts:36,55,75,107`), and `onUpdate` error logging (`on-update.tsx:12`).

## Checker Results at 7c170c466 (`jods@5.0.1`)

- **TLC (`checkers/run-all.mjs`):** 164 checks (112 pass, 52 expected counterexamples). `StoreCore[main].NoSpuriousEmptyBatchNotify` now **PASSES** (`CE-6` fixed); `MultiStoreBatch[main].NoLeakedCrossStoreBatch` **FAILS** (146 states, `FV-500-1` open) and `MultiStoreBatch[fixed]` **PASSES** all 4 invariants; `HistoryCore[main]` models per-entry `this.places` (4 pass, `ComputedMatchesHistoryPosition` fails on `HIST-2`/`HIST-6`); historical `main_9ebb8751` preserves 4.10.0 counterexamples.
- **Trace validation (`checkers/trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged, including `S5` (empty batch no-notify), `H8` (`HIST-3` fixed), `H13` (`HIST-4`/`HIST-9` fixed), and new trace `M5` (`FV-500-1` cross-store batch throw leak).
- **Property-based tests (`checkers/property-tests.mjs`):** 26/29 pass, 3 fail (`PBT-H3`, `PBT-H4`, `PBT-17`; 200 runs each). `PBT-3` (empty batch) now passes 200/200; `PBT-12` updated for the 5.0.0 read-log engine (`jods.n`); added `PBT-16` (verifies `peek()` throw-vs-return fix) and `PBT-17` (reproduces `FV-500-1`).
- **Core reproductions (`checkers/repro-bugs.mjs`):** 2/20 reproduce: `CE-7` (documented behavior, not a bug) and `FV-500-1` (open in `5.0.0`). `CE-6` and `FV-500-PEEK` are **FIXED** in `5.0.0`.
- **History reproductions (`checkers/repro-history.mjs`):** 2/13 reproduce (+2 controls): `HIST-2` and `HIST-6` remain open; `HIST-3`, `HIST-4`, `HIST-5`, `HIST-7`, and `HIST-9` are **FIXED** in `5.0.0`.
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore` (left untouched).

## Changes from 9ebb87513 to 7c170c466 (`jods@5.0.1`)

- `src/core/store/engine.ts` & `src/batch/index.ts` (PR #530 `4978e8dec`, PR #550 `7c170c466`): replaced the 4.x signal-per-key core (12 deleted `src/core/store/*` and `src/core/batch-hook.ts` / `computed-hooks.ts` files) with the read-log engine in `src/core/store/engine.ts`. Removed `store.setState()`, `(state, previous)` callback arguments, `jods/history` `back/forward/canBack/canForward` aliases, and `jods/remix` + `jods/react-router`. Added reactive store getters. Fixed `CE-6` (empty batch no-notify) and `FV-500-PEEK` (`peek()` uses `c.h` so thrown vs returned identical primitives are distinct).
- `src/json/index.ts` (PR #552 `d6d2e5bd8`, `jods@5.0.1`): added plain-value fast path in `copy()` (`src/json/index.ts:33-128`) without proxy traversal and fixed `json({ cart: cart.getState() })` getter `this` binding (`"set" in x ? v : root`).
- `src/history/core.ts`: replaced the legacy 4.x computed-registry module with per-entry `this.places` WeakMap populated via `recall()`, fixing `HIST-3`, `HIST-4`, `HIST-5`, `HIST-7`, and `HIST-9`. `HIST-2` and `HIST-6` remain open because `travelTo()` (`src/history/core.ts:453-482`) never deletes computed keys absent from `targetEntry`.
- Open bug found & modeled on `5.0.0`: `FV-500-1` (`src/batch/index.ts:31-46`), where throwing inside `batch(A, fn)` after `beginBatch(B)` only splices `A` from `G.batches`, leaving `B` permanently leaked.

## Checker Results at 9ebb87513 (`jods@4.10.0`)

- **TLC (`checkers/run-all.mjs`):** 152 checks (102 pass, 50 expected counterexamples; identical pass/fail matrix to `6cd65753a` as `src/core/`, `src/batch/`, and `src/history/` did not change in `4.10.0`).
- **Trace validation (`checkers/trace-validator.mjs`):** 36/36 traces admitted (158 JS transitions), 0 diverged, 0 vacuous.
- **Property-based tests (`checkers/property-tests.mjs`):** 24/27 passed, 3 failed (200 runs each, seeds `20261219..20261248`). Only open-bug properties `PBT-3` (CE-6 global sub), `PBT-H3` (HIST-2..7), and `PBT-H4` (HIST-6) fail.
- **Core bug reproductions (`checkers/repro-bugs.mjs`):** 2/18 reproduced (unchanged from `6cd65753a`): `CE-6` (partial: global subscriber only) and `CE-7` (documented behavior, not a bug).
- **History reproductions (`checkers/repro-history.mjs`):** 6/13 reproduced (+2 controls, unchanged from `6cd65753a`): `HIST-2`..`HIST-7` still reproduce.
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync`, `jods/persist` / `jods/persist/local`, and `LazyCore`. Replayed against `9ebb87513`: all 6 replay checkers, JS reproductions, `every-order`, `random-tabs` (3600 programs), and `random-stream` (3000 runs) pass.

## Changes from 6cd65753a to 9ebb87513 (`jods@4.10.0`)

- `src/core/`, `src/batch/`, and `src/history/` had zero changes between `4.9.1` and `4.10.0`; no TLA+ spec required semantic changes and no tracked bugs changed status.
- `src/element/index.ts`, `src/html/hydrate.ts`, `src/html/runtime.ts` (#537, #545, #546): added opt-in `jods/html/hydrate` SSR node adoption for `static hydrate` events (`_paint` 439-454). Refreshed `src/element/index.ts` line references in `ElementBinding.tla`, `COVERAGE.md`, and `coverage.json`.
- `src/persist/` (#535, #543, #544), `src/sync/` (#531, #540), `src/h/index.ts` & `src/html/index.ts` (#533), and `src/frameworks/` (#531, #532): IndexedDB WebKit `pagehide` spill and cross-tab/Back-button preservation, symbol-key / `isPersistStorage` fixes (#317), `sync` open-socket reconnect guard, `patch()` array guard, cookie-key guards, `aria-*` boolean text fix, and React `usePersist` SSR `isLoading` alignment (all outside legacy `formal/tla/` reactive-core scope).
- All 20 pinned specification SHA-256 hashes in `formal/README.md` and `formal/coverage.json` recomputed and verified.

## Checker Results at 6cd65753a (`jods@4.9.1`)

- **TLC (`checkers/run-all.mjs`):** 152 checks (102 pass, 50 expected counterexamples). In mode `main`, `MultiStoreBatch.NoStuckQuietFlag`, `MultiStoreBatch.AllStoresNotifiedWhenIdle`, `StoreCore.NoNotifyInsideBatch`, and `DynamicDeps.NewKeyNotifiesSubscriber` now PASS; historical mode `main_97921d84` preserves all four pre-fix counterexamples.
- **Trace validation (`checkers/trace-validator.mjs`):** 36/36 traces admitted (158 JS transitions), 0 diverged, 0 vacuous. `M3` (nested cross-store batch) and `S7` (`setState` inside batch) validate the fixed `4.9.1` behaviour.
- **Property-based tests (`checkers/property-tests.mjs`):** 24/27 passed, 3 failed (200 runs each, seeds `20261219..20261248`). `PBT-4` (CE-8) and `PBT-6` (CE-1) now pass; 5 new properties (`PBT-H11` `undo()`/`redo()`, `PBT-13` store-in-store #444, `PBT-14` global subscriber #499, `PBT-15` `batch()` cleanup #528, `PBT-H12` `Date`/`Map`/`Set` undo #494) all pass 200/200. Only open-bug properties `PBT-3` (CE-6 global sub), `PBT-H3` (HIST-2..7), and `PBT-H4` (HIST-6) still fail.
- **Core bug reproductions (`checkers/repro-bugs.mjs`):** 2/18 reproduced (down from 5/18 at `97921d84`): `CE-6` (partial: global subscriber only) and `CE-7` (documented behavior, not a bug). `CE-1`, `CE-8`, and `BUG-95-2` no longer reproduce.
- **History reproductions (`checkers/repro-history.mjs`):** 6/13 reproduced (+2 controls, down from 7/13 at `97921d84`): `HIST-2`..`HIST-7` still reproduce; `HIST-11` no longer reproduces.
- **Protocol models (`formal/protocols/`):** Separate replay-checked suite covering `jods/sync` (`SyncPeers`, `SyncList`), `jods/persist` / `jods/persist/local` (`PersistTabs`, `PersistVersions`, `PersistSync`), and `LazyCore`. Replayed against `6cd65753a`: all 6 replay checkers, JS reproductions, `every-order`, `random-tabs` (3600 programs), and `random-stream` (3000 runs) pass.

## Changes from 97921d84 to 6cd65753a (`jods@4.9.1`)

- Fixed on `main` since `3.4.0`: `CE-1` (`e3965a5f`, `19e47849`), `BUG-95-2` (PR #314 / `26285272`), `CE-8` (PR #323 / `f2956b61`), and `HIST-11` (PR #323 / `f2956b61`).
- Added `formal/protocols/` in PRs #295, #361, #406, #437, #512 for `jods/sync` and `jods/persist` multi-tab/multi-peer protocols.
- Added `4.6.0`-`4.9.1` features and fixes including `undo()`/`redo()` (#424/#455), typing undo coalescing (#473/#476), store-in-store (#444), sync server fanout (#448), core/element/html size & perf refactor (#459), global subscriber retention (#499), `jods/persist/local` concurrent list merge (#501) and Back-button persistence (#522), and `batch()` queue cleanup (#528).

## Checker Results at 97921d84 (`jods@3.4.0`)

Comparison with the previous pin, `cdc267c0` (`jods@3.3.0`):

- **TLC model checks (`results/tlc-results.json`):** 144 checks total (95 PASS, 49 FAIL; all failures are expected counterexamples for open bugs or historical pre-fix modes; unchanged pass/fail matrix from `cdc267c0`).
- **Trace validation (`results/trace-validation.json`):** 36/36 traces admitted (158 total JS transitions), 0 diverged, 0 vacuous passes (`initialStates >= 1`, `reachedEnd = true`, `distinctStates >= traceLength` on every trace).
- **Property-based tests (`results/property-tests.json`):** 17/22 passed, 5 failed (200 runs per property, deterministic seeds).
  - Added `PBT-H10` verifying reactive `history` navigation (`canBack`, `canForward`, `currentIndex`, `entries`) notifies `computed()` and `subscribe()` readers across writes, `back()`, `forward()`, and `clear()` with fresh pre-notify state in same-store subscribers (PASS, 200/200 runs).
  - Added `PBT-12` verifying `pruneIdleTombstones` drops idle delete tombstones while preserving active `computed()` and `sd`-tracked tombstones until unsubscribe, `setState()` keeps the proxy target synced, and `diff()` compares shared DAG branches and terminates on cycles (PASS, 200/200 runs).
- **Core reproductions (`results/repro-bugs.json`):** 5/18 reproduced (unchanged from `cdc267c0`): `CE-1` partial, `CE-6` partial, `CE-7` documented behavior, `CE-8` open bug, `BUG-95-2` open bug.
- **History reproductions (`results/repro-history.json`):** 7/13 reproduced (2 controls; unchanged from `cdc267c0`): `HIST-2` through `HIST-7` and `HIST-11`.

## Changes from cdc267c0 to 97921d84 (`jods@3.4.0`)

- `src/history/core.ts`, `src/history/types.ts` (`fedcedab`, `86ecfa16`, `84e9e418`, `08debdda`, `37157624`): made `canBack`, `canForward`, `currentIndex`, and `entries` reactive getters (`503-562`) with a pre-notify write hook (`watchWrites`/`commitLive`/`replaceOpen` `163-215`) so same-store subscribers see fresh navigation state once per write and mixed history readers notify `computed()` and record nested writes. Reactive navigation getters are outside current `HistoryCore.tla` scope; verified by new `PBT-H10` (PASS, 200/200 runs). All `HistoryCore.tla` and `COVERAGE.md` line refs refreshed.
- `src/element/index.ts` (`dbaa9e4f`, `3848d44b`, `a1c1210a`, `826842df`, `f1a552b3`): added `static hydrate` first-connect skip + dirty tracking (`setAttribute 281-284`, `connectedCallback 338-350`, `update 352-365`, `_paint 379`), open Declarative Shadow DOM dev warning (`295-302`), and `Node`/`Node[]`/`null`/`false` render mounting (`_paint 378-396`, raising `jods/element` size-limit to 2 kB). Documented as outside `ElementBinding.tla` scope; refreshed `ElementBinding.tla`, `COVERAGE.md`, and `coverage.json` line references (`connectedCallback 292-351`, `_paint 366-422`, `_q 254-261`, `static define 203-253`, auto-tracking fallback `403-416`).
- `src/core/store/traps/helpers.ts`, `delete.ts`, `subscription.ts`, `src/diff/index.ts` (`a7370b0b`, `d7f10f1e`, `71d460a9`): added `pruneIdleTombstones` (`helpers.ts:31-46`, called from `delete.ts:35,41` and `subscription.ts:276`) to prune idle `__del` tombstones while retaining any tombstone held by signal subscribers or `sd`, and rewrote `diff()` (`eq 26-75`, `walk 82-114`, `arr 116-142`, `obj 144-166`) with ancestor-pair cycle detection so shared DAG references are compared. Verified by new `PBT-12` (PASS, 200/200 runs).
- `src/core/store/state.ts`, `src/core/store/traps/get.ts` (`68600702`): `setState_impl` (`107-215`) now syncs new and updated keys onto the proxy `target` via `Reflect.set` (`151, 166`) and logs a dev warning when ignoring a read-only computed key (`128-142`). Verified by `PBT-12` (PASS, 200/200 runs).
- `src/core/store/types.ts`, `src/core/store/index.ts`, `src/h/index.ts`, `src/element/index.ts` (`c625955f`, `125e69f4`): exported `StoreData<T>`, inferred `h()` tags and `JodsElement` roots, and readonly required computed keys (type-level only; outside TLA+ runtime scope).
- All 20 pinned specification SHA-256 hashes in `formal/README.md` and `formal/coverage.json` recomputed and verified against `sha256sum`.

## Checker Results at cdc267c0 (`jods@3.3.0`)

Comparison with the previous pin, `81a06e9c` (`jods@3.2.0`):

- **TLC model checks (`results/tlc-results.json`):** 144 checks total (95 PASS, 49 FAIL; all failures are expected counterexamples for open bugs or historical pre-fix modes; unchanged pass/fail matrix from `81a06e9c`).
- **Trace validation (`results/trace-validation.json`):** 36/36 traces admitted (158 total JS transitions), 0 diverged, 0 vacuous passes (`initialStates >= 1`, `reachedEnd = true`, `distinctStates >= traceLength` on every trace).
- **Property-based tests (`results/property-tests.json`):** 15/20 passed, 5 failed (200 runs per property, deterministic seeds).
  - Added `PBT-11` verifying PR #234: both `jods/persist/local` (`src/persist/web-storage.ts`) and `jods/persist` (`src/persist/utils.ts`) preserve live nested `computed()` properties during nested object/array snapshot rehydration and skip `__proto__`, `constructor`, and `prototype` keys without prototype pollution (PASS, 200/200 runs).
- **Core reproductions (`results/repro-bugs.json`):** 5/18 reproduced (unchanged from `81a06e9c`): `CE-1` partial, `CE-6` partial, `CE-7` documented behavior, `CE-8` open bug, `BUG-95-2` open bug.
- **History reproductions (`results/repro-history.json`):** 7/13 reproduced (2 controls; unchanged from `81a06e9c`): `HIST-2` through `HIST-7` and `HIST-11`.

## Changes from 81a06e9c to cdc267c0 (`jods@3.3.0`)

- `src/persist/indexeddb.ts` (`cc29673a`, `048265f1`, `630ee7b4`, PR #237): added lean `jods/persist/indexeddb` subpath (1.2 kB cap), opening IndexedDB without a hardcoded version and closing connections on `versionchange`. Documented as outside current TLA+ model scope in `COVERAGE.md` / `coverage.json`.
- `src/persist/local.ts`, `src/persist/session.ts`, `src/persist/web-storage.ts`, `src/persist/utils.ts` (`179ebbab`, PR #234): added lean `jods/persist/local` and `jods/persist/session` subpaths, nested object/array merge preserving live `computed()` properties on load, and filtering of `__proto__`, `constructor`, and `prototype` keys during snapshot rehydration. Subpaths are outside current TLA+ model scope; rehydration safety is verified by new `PBT-11` (PASS, 200/200 runs).
- `src/element/index.ts` (`b4b30090`, PR #225): added dev-only microtask warning in `JodsElement.define()` (`158-208`) when `define()` runs before `static props` or `static shadow` finishes initializing. Refreshed `ElementBinding.tla`, `COVERAGE.md`, and `coverage.json` line references (`connectedCallback` `243-280`, `_paint` `291-329`, `_q` `209-216`, auto-tracking fallback `310-323`, `subscriber-bag.ts` `32-41, 43-65`, `subscription.ts` `280-286`); dev warning is outside TLA+ model scope.
- All 20 pinned specification SHA-256 hashes in `formal/README.md` and `formal/coverage.json` recomputed and verified against `sha256sum`.

## Checker Results at 81a06e9c (`jods@3.2.0`)

Comparison with the previous pin, `2f11d16d` (`jods@3.1.1`):

- **TLC model checks (`results/tlc-results.json`):** 144 checks total (95 PASS, 49 FAIL; all failures are expected counterexamples for open bugs or historical pre-fix modes; unchanged pass/fail matrix from `2f11d16d`).
- **Trace validation (`results/trace-validation.json`):** 36/36 traces admitted (158 total JS transitions), 0 diverged, 0 vacuous passes (`initialStates >= 1`, `reachedEnd = true`, `distinctStates >= traceLength` on every trace).
- **Property-based tests (`results/property-tests.json`):** 14/19 passed, 5 failed (200 runs per property, deterministic seeds).
  - Added `PBT-10` verifying PR #221 (#218) bumps `STORE_GEN` inside `setState_impl` before notifying subscribers so `json(store)` inside `subscribe()` and `onUpdate()` sees the updated state rather than stale cached JSON (PASS, 200/200 runs).
  - Expanded `PBT-H9` to exercise `forward()` alongside `back()` and `travelTo(0)` with `computed()` defined (PASS, 200/200 runs).
- **Core reproductions (`results/repro-bugs.json`):** 5/18 reproduced (unchanged from `2f11d16d`): `CE-1` partial, `CE-6` partial, `CE-7` documented behavior, `CE-8` open bug, `BUG-95-2` open bug.
- **History reproductions (`results/repro-history.json`):** 7/13 reproduced (2 controls; unchanged from `2f11d16d`): `HIST-2` through `HIST-7` and `HIST-11`.

## Changes from 2f11d16d to 81a06e9c (`jods@3.2.0`)

- `src/element/index.ts` (`36c5088d`, PR #217 / #213): added zero-config automatic store tracking in `JodsElement.render()` (`_paint` lines `264-277`, teardown in `_q` lines `163-170`, render subscriber stack `rs` at line `21`) when no explicit `store`/`stores` are declared (`0 B` core delta). Refreshed `ElementBinding.tla`, `COVERAGE.md`, and `coverage.json` line references (`connectedCallback` `197-234`, `_paint` `245-283`, `static props` `10-129`, `static define()` `158-162`); auto-tracking fallback is documented as outside current `ElementBinding` model scope.
- `src/core/store/state.ts` & `src/core/store/traps/get.ts` (`145f99a0`, PR #221 / #218): moved `bumpStoreGen(sc)` into `setState_impl` (`state.ts:151-153`) before the subscriber notification loop so `json(store)` inside `subscribe()`/`onUpdate()`/`jods/persist`/`jods/history`/`jods/sync` sees the updated generation. Refreshed `state.ts`/`traps/get.ts` line ranges across TLA+ headers, `COVERAGE.md`, and `coverage.json`; verified by new `PBT-10` (PASS, 200/200 runs).
- `formal/COVERAGE.md` & `formal/checkers/property-tests.mjs`: fixed `HistoryCore` `Init` row `addEntry` line reference (`61` -> `63`) and expanded `PBT-H9` to also test `forward()`.
- All 20 pinned specification SHA-256 hashes in `formal/README.md` and `formal/coverage.json` recomputed and verified against `sha256sum`.

## Checker Results at 2f11d16d (`jods@3.1.1`)

Comparison with the previous pin, `fc01b76f` (`jods@3.1.0`):

- **TLC model checks (`results/tlc-results.json`):** 144 checks total (95 PASS, 49 FAIL; all failures are expected counterexamples for open bugs or historical pre-fix modes). Added 5 historical `HistoryCore[main_fc01b76f]` checks preserving the pre-#206 `HIST-1` counterexamples; on `main`, `HistoryCore[main].StateMatchesCurrentEntry`, `HistoryCore[main].RecordingConsistent`, and `HistoryCore[main_throttle100].StateMatchesCurrentEntry` now PASS.
- **Trace validation (`results/trace-validation.json`):** 36/36 traces admitted (158 total JS transitions), 0 diverged, 0 vacuous passes (`initialStates >= 1`, `reachedEnd = true`, `distinctStates >= traceLength` on every trace). `H9` now validates immediate synchronous recording after `back()` (#201 / `HIST-1` fixed), and `H12` validates synchronous recording after `back()` with `computed()` defined (#201).
- **Property-based tests (`results/property-tests.json`):** 13/18 passed, 5 failed (200 runs per property, deterministic seeds).
  - `PBT-H5` flipped from FAIL to **PASS** (200/200 runs): writes issued synchronously right after `back()` are now recorded immediately (#201 / PR #206).
  - Added `PBT-H9` verifying PR #206 (#201) keeps recording unrelated writes after `back()`/`forward()`/`travelTo()` when `computed()` is defined (PASS, 200/200 runs).
  - Added `PBT-9` verifying PR #209 (#203) refreshes cross-store `computed()` values in `json(store)` on foreign writes while reusing cached root identity when unchanged (PASS, 200/200 runs).
- **Core reproductions (`results/repro-bugs.json`):** 5/18 reproduced (unchanged from `fc01b76f`): `CE-1` partial, `CE-6` partial, `CE-7` documented behavior, `CE-8` open bug, `BUG-95-2` open bug.
- **History reproductions (`results/repro-history.json`):** 7/13 reproduced (2 controls; down from 8/13 at `fc01b76f`): `HIST-1` no longer reproduces after PR #206 (`s.count = 5` right after `back()` is recorded immediately). Remaining 7: `HIST-2` through `HIST-7` and `HIST-11` (top-level added key survives `back()`; nested added key is removed by `back()`).

## Changes from fc01b76f to 2f11d16d (`jods@3.1.1`)

- `src/history/core.ts` & `src/history/test-adapter.ts` (`94119329`, PR #206 / #201): moved `store.getState()` before the `isTimeTraveling` guard in the store subscriber (`core.ts:72`) so whole-store subscription tracking survives `computed()` restoration, refreshed `lastProcessedState` after `restoreComputedProperties()` (`core.ts:283`), and cleared `isTimeTraveling = false` synchronously in `travelTo()`'s `finally` block (`core.ts:290`) instead of `setTimeout(..., 10)`. Fixes `HIST-1` and #201; modeled via `SyncTimeTravelReset` in `HistoryCore.tla` (pre-#206 behavior retained in `Mode = "main_fc01b76f"`), verified by `repro-history.mjs` (`HIST-1` -> `NOT_REPRO`), `PBT-H5` (now PASS), `PBT-H9` (PASS), and traces `H9`/`H12`. Also fixed a pre-existing bug in `HistoryCore.tla` `Mode = "fixed"` `Clear` (caught by TLC once `Unlock` was removed from `fixed`) where future-branch computed definitions were rebased onto `idx = 0`.
- `src/json/index.ts` (`8507da28`, PR #209 / #203): tracked `computed()` paths in `storeSnapshots` and added `readComputed` / `refreshComputed` (`lines 24-32, 90-103`) so `json(store)` refreshes cross-store `computed()` values on `STORE_GEN` cache hits while keeping the cached root reference when computed values are unchanged. Verified by `PBT-9` (PASS, 200/200 runs); `CORE-074`..`CORE-076` line ranges refreshed in `COVERAGE.md` / `coverage.json`.
- `src/persist/utils.ts` (`6f7c781d`, PR #212 / #204): moved persist metadata into a `WeakMap` (stopping the `"Symbol()"` key leak) and skipped `computed()` properties on save/load. Outside current TLA+ model scope; noted in `BUG_COVERAGE.md` / `COVERAGE.md`.
- `src/sync/computed.ts`, `src/sync/core.ts`, `src/sync/patch.ts` (`0a618535`, PR #215 / #205): omitted `computed()` keys from outgoing sync diffs/patches and suppressed remote-patch echo sends so `throttle: 0` array deletions converge without a trailing `{}`. Outside current TLA+ model scope; noted in `BUG_COVERAGE.md` / `COVERAGE.md`.
- All TLA+ header comments, `COVERAGE.md`, `coverage.json`, `BUG_COVERAGE.md`, and `BUG_COVERAGE.json` line references and SHA-256 hashes are refreshed to `2f11d16d`.

## Earlier Changes (a8e0affb to fc01b76f, `jods@3.1.0`)

- `src/core/store/state.ts` & `src/core/store/subscription.ts` (`8202c425`, `bf2bcfc5`, `bbb1f771`, PR #199 / #197): added `snapshotForSubscriber` (`state.ts:76-101`) and `evaluatedWaveSnap` (`subscription.ts:43-72`) so `onUpdate`/`subscribe`/`setState` snapshots evaluate tracked top-level `computed()` keys and reuse the prior evaluated snapshot (`pe`) as `prev`. `getState()` intentionally stays raw, nested objects keep identity, and nested computed keys remain wrappers. Resolves `CE-5` for subscriber snapshots; verified by `repro-bugs.mjs` (`CE-5` -> `NOT_REPRO`) and `PBT-8`.
- `src/history/core.ts` (`04d6d324`, PR #198 / #196): `History` now subscribes via `store.subscribe(() => { ... })` and compares `store.getState()` against the detached `lastProcessedState` JSON and deep-cloned `previousEntry.state`, removing `aliasArmed`/`observedState`/`sharesContainer`. Fixes `HIST-10` (all 5 nested/array mutation cases now record entries); verified by `repro-history.mjs` (`HIST-10` -> `NOT_REPRO`) and `PBT-H8`.
- `src/element/index.ts` (`41d76587`, PR #190): added `JodsElement.define(tag)` static registration helper (`lines 155-159`). Noted as unmodeled convenience helper in `ElementBinding.tla`, `COVERAGE.md`, and `coverage.json`.

## Earlier Changes (7ba791bd to a8e0affb, `jods@3.0.0`)

- `src/batch/index.ts` & `src/core/batch-hook.ts` (`8f45e4b8`, `dcefee27`, PR #170): moved `batch`, `beginBatch`, and `commitBatch` off the store instance onto optional `jods/batch`; shared `batchStack` (`Symbol.for("jods.bh")`) and `signalDeferral` (`Symbol.for("jods.sd")`) on `globalThis` for mixed ESM/CJS loads. Checkers resolve `dist/batch.js` via `JODS_BATCH_URL()` in `checkers/paths.mjs`.
- `src/` layout cleanup (`8f45e4b8`, PR #170): moved `computed`, `diff`, `json`, `history`, and `life-cycle` out of `src/core/` to top-level `src/` folders.

## Earlier Changes (25abae0f to 7ba791bd, `jods@2.4.0`)

- `src/history/core.ts` (`7a25a6c0`, PR #116): implemented `throttleMs` trailing-snapshot coalescing (`scheduleCapture`, `flushPendingCapture`, `cancelPendingCapture`), flush before `travelTo`/`back`/`forward`/`clear`, and cancel on `destroy`. Modeled in `HistoryCore.tla` (`ThrottleCoalesced`, `DoFlush`, `flushes`); pre-#116 behavior preserved in `Mode = "main_25abae0f"`.
- `src/element/index.ts` (`bf76d3e4`, `eba93db9`, `e84c870c`, `a4a97e0e`, `0c860cbe`, `jods@2.3.0`/`2.3.1`): added plain-object `static props` with attribute coercion and dev-only deep-freeze of mutable defaults (`dist/element.dev.js`).
- `src/list/index.ts` (`a636d8bf`, `de67639c`, PR #112): added optional standalone `jods/list` keyed DOM reconciliation helper (600 B cap, 0 core imports). Inventoried as unmodeled in `COVERAGE.md` / `coverage.json`.
- `package.json` / build (`5082a7f9`, PR #118): fixed `node16`/`nodenext` `.d.ts`/`.d.cts` declaration resolution. `ISSUE-118` marked `fixed_on_main` in `BUG_COVERAGE.md` / `BUG_COVERAGE.json`.

Council rulings (2026-12-19, updated for `jods@3.3.0`):
- BUG-95-2: genuine open bug (GitHub issue #95 is closed, but the behavior still reproduces on `cdc267c0`).
- CE-5: **FIXED for subscriber snapshots** in PR #199 (`jods@3.1.0`); `getState()` intentionally stays raw (and `json()` evaluates computeds).
- CE-7: documented behavior / doc clarification, not a bug (`docs/docs/batch.md` explicitly states pre-throw writes are applied).
- CE-6 (low-severity, partially fixed) and CE-8: real open bugs on `main` @ `cdc267c0`.
- HIST-1: **FIXED** in PR #206 (`94119329`, `jods@3.1.1`, #201); `isTimeTraveling` is now cleared synchronously in `finally` and `store.getState()` runs before the guard.
- HIST-10: **FIXED** in PR #198 (`04d6d324`, `jods@3.1.0`); nested writes, nested deletes, and array mutations now record history entries.
