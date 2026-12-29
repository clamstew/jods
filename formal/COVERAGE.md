# Jods Core Formal Verification Coverage Map

- **Repository:** `clamstew/jods` (`main`)
- **Pinned Commit SHA:** `e434023bb4f601ccce682eec960a360a1d42bee9` (`e434023bb`, `jods@6.0.0`, tag `v6.0.0`, Release PR #634 + PR #645 on 2026-12-28; previous pin `4edf0dba2`)
- **TLC mode `main`:** models `9ebb87513` (`jods@4.10.0`) behaviour (including CE-1, CE-8, BUG-95-2, and HIST-11 fixes from 4.x, plus PR #206 synchronous `isTimeTraveling` reset in `HistoryCore`, PR #199 top-level `computed()` subscriber snapshots, PR #198 nested/array history recording, PR #170 `jods/batch` split and `src/` folder cleanup, PR #116 `throttleMs` coalescing in `HistoryCore`, per-store batch scoping (PR #97), and the batch dependency filter); model outcomes quoted below as `main` are outcomes for that mode. Historical modes `main_fc01b76f` (`HistoryCore` pre-#206 10 ms window), `main_25abae0f` (`HistoryCore` pre-#116), and `main_40597ec` (`StoreCore`, `MultiStoreBatch`, `HistoryCore`) keep earlier behaviours.
- **Line numbers:** every `file:lines` reference in this document is for `9ebb87513` (`jods@4.10.0`, refreshed from `6cd65753a`, including `src/element/index.ts` lines updated for PR #537).
- **Source inventory:** independent coverage inventory of `clamstew/jods` @ `f4c60f9`, with line numbers remapped to `9ebb87513` (125 items; 80 in reactive core across `src/core`, `src/batch`, `src/computed`, `src/diff`, `src/json`, `src/life-cycle`)

## Spec kinds

> **`ElementBinding.tla`, `ComputedEdgeCases.tla`, and the mode-toggled parts of `DynamicDeps.tla` (the `CE-9` leak and `BUG-95-2` new-key outcomes) are regression sketches (mode-toggled abstractions, not mechanistic models of `src/`).** They capture known regressions and contracts concisely by switching outcomes on a `Mode` constant (for example `IF Mode \in {"main_e857da1", "main"}`), rather than modelling the algorithms in `src/` step by step. A PASS or FAIL from them records the expected outcome for that mode; it is not an independent mechanistic verification of `src/`. They will be deepened into mechanistic models in follow-up PRs. `StoreCore`, `ComputedCore`, `MultiStoreBatch` and `HistoryCore` are mechanistic models; `NestedAndNotify` is semi-mechanistic.

## Summary

All live line numbers in this document refer to `clamstew/jods` @ `e434023bb4f601ccce682eec960a360a1d42bee9` (`jods@6.0.0`). **Note:** `HistoryCore.tla` is **not re-modeled for 6.0** (PR #639 replaced 5.x snapshot-based `entries[]` with change-based `Step[]` undo in `src/history/core.ts:1-203`). Counts below equal the row counts of the tables that follow and of `coverage.json`.

| Scope | Covered | Partly covered | Not covered | Total |
|---|---:|---:|---:|---:|
| `src/core` (`CORE-001`..`CORE-080`) | 34 | 10 | 36 | 80 |
| `history` (`HIST-081`..`HIST-088`) | 5 | 2 | 1 | 8 |
| `element` (`ELEM-110`..`ELEM-113`) | 0 | 1 | 3 | 4 |
| `persist`, `sync`, `stream`, `frameworks` | 0 | 0 | 32 | 32 |
| `list` (`jods/list`, PR #112) | 0 | 0 | 1 | 1 |
| **Total inventory** | **39** | **13** | **73** | **125** |
| PR #107 behaviors (`PR107-P1`..`PR107-P17`, tracked separately, not part of the 125 inventory items) | 0 | 10 | 7 | 17 |

## HistoryCore action -> source mapping (NOT re-modeled for 6.0; 5.x snapshot model vs 6.0 change-based src/history/core.ts:1-203)

| TLA+ action | Source file & lines | Function(s) | Inventory IDs | Notes |
|---|---|---|---|---|
| `Init` | `src/history/core.ts:40-128`, `src/history/index.ts:1-30` | `History` constructor, `history()` | HIST-082, HIST-081 | `maxEntries` (43, `|| 50`), `throttleMs` parsed and stored (45-51; PR #116 / #147), `active` (56); initial entry via `addEntry` (72); subscriber `rec` (75-124) reads `store.getState()` before the `isTimeTraveling` guard (81, PR #206 / #201), arms record sub (85), ignores updates while `isTimeTraveling` (87-92), seals open pre-notify entries (103-105), and schedules capture via `scheduleCapture` (119); `watchWrites()` hooks live pre-notify commit (126, 163-215). |
| `Write` | `src/history/core.ts:163-352` | `watchWrites`, `commitLive`, `scheduleCapture`, `flushPendingCapture`, `cancelPendingCapture`, `captureCurrentState`, `addEntry` | HIST-083 | Immediate path when `throttleMs <= 0` (218-220); otherwise coalesce until the window ends (222-233). Truncates future entries (322-324), pushes, `setStoreHistoryIndex(store, idx)` BEFORE trimming (332), trims to `maxEntries` (340-348). On `main` @ `97921d84` (`SyncTimeTravelReset`), `ttLock` stays `FALSE`; historical modes retain the `ttLock` window. |
| `AssignComputed` | `src/core/store/engine.ts:523-545, 86`, `src/history/core.ts:23-32`, `src/history/core.ts:244-247` | `registerComputedDefinition`, `recordComputedDefinition` | CORE-072, CORE-073 | Definition stamped with current registry index (80). |
| `AssignComputedInBatch` | `src/core/store/engine.ts:523-545` | computed assignment of `setTrap` | CORE-073 | On 40597ec the batch branch stored the raw computed without `ck.add` or registration (HIST-9); since a2af28f computed assignment (83-88) runs `ck.add` and registers the definition inside a batch too, so HIST-9 no longer reproduces. |
| `OverwritePlain` | `src/core/store/engine.ts:523-545, 50-64` | `setTrap` | CORE-038, CORE-039 | Plain overwrite of a batch-assigned computed succeeds (not in `ck`) and IS recorded as a new entry in JS; the model records it (entries hold only `count`, so the entry repeats the count). |
| nested computed assignment | `src/core/store/engine.ts:468-570` (computed assignment 214-218) | nested `set` | CORE-029, CORE-073 | Registers under dotted path; restore uses `setNestedValue` (155-171). Does not notify, so no entry is added. Nested paths abstracted as one slot. |
| `DeleteComputed` | `src/core/store/engine.ts:546-558` | `deletePropertyTrap` | CORE-042 | Removes from `ck`; no tombstone in registry (HIST-3). |
| `Travel` / `Back` / `Forward` | `src/history/core.ts:357-413, 458-488` | `travelTo`, `back`, `forward` | HIST-084, HIST-086 | Flushes pending throttle before travel (359, 459, 475). `isTimeTraveling` set (374), `setState` of snapshot (391), `restoreComputedProperties` (395), `lastProcessedState` refreshed (399), `isTimeTraveling` cleared synchronously in `finally` (406; PR #206 / #201 fixed HIST-1), and `notifyNav()` fires (411). `travelTo` is a no-op when `active` is false (361-371). |
| restore | `src/history/core.ts:420-453`, `src/history/core.ts:244-247, 140-146, 180-185` | `restoreComputedProperties`, `getComputedDefinition`, `getComputedKeys` | HIST-085, CORE-073 | Lookup picks greatest `historyIndex <= t`, first on ties (117-122), falls back to `definitions[0]` (125-128); only assigns when a definition is returned, never removes. |
| `Clear` | `src/history/core.ts:572-592` | `clear` | HIST-086 | Flushes pending throttle first (574); keeps current entry; increments `this.count++` (584, PR #573) and bumps pulse nav readers (590). |
| `Destroy` | `src/history/core.ts:597-612` | `destroy` | HIST-086 | Cancels pending throttle (597), commits live write (598), unsubscribes `live`/`rec` (601), bumps pulse (603), and unwatches live writes (600); unsubscribes and clears `navSubs` (612); `active` stays true, so travel still works. Modeled as recording off. Not equivalent to `active: false`, which also disables travel. |
| `Tick` | `src/history/core.ts:20, 26-27, 36-42, 105-148` | `throttleMs`, `scheduleCapture`, `flushPendingCapture`, `cancelPendingCapture` | HIST-088 | On `main` @ `81a06e9c` (PR #116 / #147), `throttleMs > 0` coalesces rapid writes into a trailing snapshot, flushes on navigation/clear, and cancels on destroy. Historical mode `main_25abae0f` still ignores `throttleMs`. |
| `Unlock` | `src/history/core.ts:291` (historical pre-#206 modes only) | sync reset on `main`, timeout callback on historical modes | HIST-084 | On `main` @ `81a06e9c`, `isTimeTraveling` clears synchronously in `finally` (`SyncTimeTravelReset`), so `Unlock` is only reachable in `main_fc01b76f`, `main_25abae0f`, and `main_40597ec`. |

### Honest limits of HistoryCore

- One store, one primitive top-level data key (`count`), one root computed slot whose definition is a multiplier. Nested data, nested computed paths, key addition/removal, multiple histories per store, `setState` as a distinct write path, and `json()`-visible diffs are abstracted away.
- Nested writes and array mutations are usually not recorded in JS (HIST-10, `checkers/repro-history.mjs`; classified as a design/bundle trade-off for Clay); the model cannot express this.
- Undo/back does not remove keys added after the target entry (HIST-11). In the HIST-11 checks, a nested added key did not survive `back()`, and a deleted top-level key was restored by `back()`.
- A plain overwrite of a batch-assigned computed is recorded (fixed in the model); entries store only `count`, so the new entry is represented by a repeated count value. The batch-assigned computed itself is a function that `JSON.stringify` drops, so such keys vanish from entries.
- `destroy()` vs `active: false`: after `destroy()` travel still works; with `active: false`, `travelTo` is a no-op. The model guards `Travel` with `StartActive` and does not disable travel after `Destroy`.
- Computed definitions supplied in the initial state are never registered (`initializeStateAndSignals`, `state.ts:152-197`), so travel restores their evaluated plain value. Not modeled.
- Restore re-registers definitions: restoring assigns through `setTrap` (`set.ts:40/86`) or nested set (`proxy.ts:214-218`), appending a registry record stamped with the target index. Not modeled.
- Computeds assigned before the registry hook is installed (`src/history/index.ts:1-30`) are not recorded. Not modeled.
- Multiple history instances on one store share one registry index; a travel by one instance is recorded by another. Not modeled.
- Entries store only `count`; diffs/timestamps are not modeled.
- The 10 ms `isTimeTraveling` window is modeled as a nondeterministic lock released by `Unlock`; real time is not modeled.
- The ghost log defines the intended versioning rule (latest assignment with greatest retained index <= t, tombstones for delete/plain overwrite); disagreements are reported as counterexamples, and each was reproduced in JS.
- `StateMatchesCurrentEntry` and `RecordingConsistent` both fail only because of the 10 ms window (HIST-1); they report the same bug. In `fixed` mode both still fail for the same reason, because the proposed fixes do not address HIST-1.
- `ThrottleCoalescesWrites` is vacuous whenever `ThrottleMs = 0` (its antecedent is false), including the default cfg. It is meaningful in `main_throttle100`, where it **PASS**es on `main` @ `a8e0affb` (PR #116 / #147 implemented coalescing), and still **FAIL**s in historical `main_25abae0f_throttle100` (pre-#116 `HIST-8`). It is weak: it allows up to 2 entries and says nothing about writes after a `Tick`.
- `fixed` mode is a proposed design, not an implemented PR; it still shows the 10 ms lock bug because the proposed fixes did not address it.

## Modeled Actions & Interleavings -> Source Code Mapping (line numbers @ e434023bb; TLC mode main = e434023bb behaviour)

| TLA+ Model | Action / Transition | Source File & Lines | Function(s) | Inventory IDs |
|---|---|---|---|---|
| `StoreCore.tla` | `Init` | `src/core/store/engine.ts:647-667`, `src/core/store/engine.ts:602-645` | `createStore`, `initializeStateAndSignals` | CORE-001..004 |
| `StoreCore.tla` | `SubscribeNormal` | `src/core/store/engine.ts:602-632` (initial call 291-339, retrack 132-190), `src/core/store/engine.ts:487-522` | `subscribe_impl`, `retrack`, `getTrap` | CORE-005, 006, 020, 047, 049, PR107-P1 |
| `StoreCore.tla` | `SubscribeSkipInitial` | `src/core/store/engine.ts:602-632` | `subscribe_impl` (`skipInitialCall` adds to globals) | CORE-047, 050 |
| `StoreCore.tla` | `SubscribeThrows` | `src/core/store/engine.ts:602-632` | `subscribe_impl` initial call (try/catch/finally on f4c60f9; unsubscribe + rethrow 292-295) | CORE-005, 047, 049, PR107-P5 |
| `StoreCore.tla` | `Unsubscribe` | `src/core/store/engine.ts:602-632` | unsubscribe closure | CORE-051, PR107-P6 |
| `StoreCore.tla` | `ProxySetOutsideBatch` | `src/core/store/engine.ts:523-545`, `src/core/store/engine.ts:602-632` | `setTrap`, `notifySubscribersForProxySet` | CORE-007, 037, 039, 040, 052, 053 |
| `StoreCore.tla` | `ProxySetInsideBatch` | `src/core/store/engine.ts:523-545`, `src/core/store/engine.ts:354-381` | `setTrap`, `recordBatchChange` | CORE-007, 036, 056 |
| `StoreCore.tla` | `SetStateCall` | `src/core/store/engine.ts:487-522`, `src/core/store/engine.ts:602-645` | `getTrap`, `setState_impl` | CORE-013, 014 |
| `StoreCore.tla` | `ProxyDeleteOutsideBatch` | `src/core/store/engine.ts:546-558` | `deletePropertyTrap` | CORE-042 |
| `StoreCore.tla` | `BeginBatch` / `EndBatchNormal` / `EndBatchThrows` | `src/batch/index.ts:8-48, 130-155, 162-219, 225-238, 241-264`, `src/core/store/engine.ts:354-381`, `src/core/store/engine.ts:105-289, 125-149` | `batch`, `beginBatch`, `commitBatch`, `flushOuterBatchNotifications`, `applyBatchedChanges` | CORE-008, 009, 055, 058..063 |
| `StoreCore.tla` | `ReentrantWriteStart` / `ReentrantWriteFinish` | `src/core/store/engine.ts:602-632, 220-233` | `trackingCallback` (`busy` -> `__rq`, follow-up re-notify), `notifyOne` | CORE-048, 052, PR107-P3 |
| `ComputedCore.tla` | `ReadC1` / `ReadC2` | `src/core/store/engine.ts:669-751`, `src/core/store/engine.ts:487-522, 119-123` | `computed` getter, `getTrap` | CORE-006, 017, 019, 064, 067, 068, 070 |
| `ComputedCore.tla` | `WriteX` | `src/core/store/engine.ts:105-289`, `src/core/store/engine.ts:669-751` | `createSignal.write`, `markDirty` | CORE-007, 064, 065 |
| `ComputedCore.tla` | `BeginBatch` / `CommitBatch` | `src/batch/index.ts:8-48, 225-264`, `src/core/computed-value.ts:1-33`, `src/core/store/engine.ts:105-289, 125-139` | `flushOuterBatchNotifications`, `markAllComputedDirty`, `flushDeferredSignalNotifications` | CORE-008, 009, 058, 065, 071, PR107-P9 |
| `MultiStoreBatch.tla` | `StartBatch` / `WriteStore` / `EndBatch` | `src/core/store/engine.ts:354-381, 27-33`, `src/batch/index.ts:8-48`, `src/core/store/engine.ts:523-545`, `src/core/store/engine.ts:602-632` | global `batchStack`, `isBatchActive`, `batch`, `queueStoreTrackersForKey` | CORE-004, 007, 008, 036, 037, 055, 058..061, PR107-P8 |

### Property notes for TLC mode `main` (models `main` @ `e434023bb`; the historical comparison mode `main_f4c60f9` is `ComputedEdgeCases` only)

- `StoreCore.LatestStateWhenIdle`: the earlier failure on `main` came from the re-entrant abstraction (a key-tracking subscriber that reverted its own key was not re-notified in the model, while JS re-notifies it through the `__rq` follow-up, `[0,1,0]`). The model now re-notifies such subscribers, notifies the other eligible subscribers of the triggering write, and treats a `skipInitialCall` subscriber as not yet called. A global subscriber is not re-notified by its own re-entrant write in JS; the specification variable `selfReentered` records that case until the subscriber is notified again. With these changes the invariant passes on `main`.
- `ComputedCore.BatchSnapshotFresh`: previously compared the batch-commit snapshot with `x` after later writes, so it failed on `main` for `BeginBatch -> CommitBatch -> WriteX`. It now compares against `snapX`, the value of `x` at commit time, and passes on `main`. It still fails on `main_e857da1` (CE-3/CE-4 era staleness).
- `MultiStoreBatch.AllStoresNotifiedWhenIdle`: fails on `main` because of the remaining CE-1 stuck-quiet behavior, not CE-2 (CE-2 is fixed).
- `NestedAndNotify`: `CommitBatch` of an empty batch does not notify in that model, but JS notifies on an empty batch (CE-6, modeled in StoreCore). No NestedAndNotify property depends on empty batches.

## Per-Item Coverage Table (`CORE-001`..`CORE-080`)

| ID | Area | Source (`file:lines` @ fc01b76f) | Function | Status | Models / Checkers | Notes |
|---|---|---|---|---|---|---|
| CORE-001 | store creation | `src/core/store/index.ts:1-31` | `store` | **covered** | StoreCore, trace-validator, property-tests | Store creation via store() -> createStore(). |
| CORE-002 | store creation | `src/core/store/engine.ts:647-667` | `createStore` | **covered** | StoreCore, ComputedCore, MultiStoreBatch, trace-validator, property-tests | Per-store signals, ck, sd, globals, busy, active, pb, STORE_QUIET. |
| CORE-003 | store creation | `src/core/store/engine.ts:602-645` | `initializeStateAndSignals` | **partly covered** | StoreCore, ComputedCore, trace-validator, repro-bugs | Plain signals & computed() keys covered; getter-defined keys tested in JS (CE-5 note) but not separately branched in TLA+. |
| CORE-004 | store creation | `src/core/store/engine.ts:55-100` | `STORE_* symbols / bumpStoreGen` | **partly covered** | StoreCore, MultiStoreBatch, trace-validator, repro-bugs | STORE_GEN and STORE_QUIET modeled; STORE_NESTED / json() cache epoch not yet modeled. |
| CORE-005 | signals / dependency tracking | `src/core/store/engine.ts:105-127` (re-exported from `signal.ts:2-6`) | `getCurrentSubscriber / setCurrentSubscriber` | **covered** | StoreCore, ComputedCore, trace-validator, repro-bugs | currentSubscriber variable at subscriber-bag.ts:1. Global currentSubscriber tracking; leak on throw fixed on f4c60f9 (CE-9). |
| CORE-006 | signals / dependency tracking | `src/core/store/engine.ts:105-289` | `createSignal.read` | **covered** | StoreCore, ComputedCore, trace-validator, property-tests | Signal read tracks currentSubscriber into signal subscribers. |
| CORE-007 | signals / dependency tracking | `src/core/store/engine.ts:105-289` | `createSignal.write` | **covered** | StoreCore, ComputedCore, MultiStoreBatch, trace-validator, property-tests, repro-bugs | Object.is no-op check, immediate notify vs deferred queuing during batch. |
| CORE-008 | signals / batching | `src/core/store/engine.ts:105-289, 37-39, 44-46` | `beginSignalNotificationDeferral / endSignalNotificationDeferral / isSignalNotificationDeferred` | **covered** | StoreCore, ComputedCore, MultiStoreBatch, trace-validator, property-tests | Global notificationDeferralDepth. |
| CORE-009 | signals / batching | `src/core/store/engine.ts:105-289, 125-139, 145-149` | `queueSignalSubscribers / flushDeferredSignalNotifications / resetSignalNotificationDeferral` | **covered** | ComputedCore, StoreCore, trace-validator, repro-bugs | Pending signal callback queuing and deferred flush. PR #107 additions queuePendingCallback (62-64), flagPendingComputedSubscriber (70-73), flushPendingComputedSubscribers (79-99) and signalDeferral.c (14-24) are listed under PR107-P9. |
| CORE-010 | snapshots | `src/core/store/engine.ts:602-645` | `getState_impl` | **partly covered** | StoreCore, ComputedCore, trace-validator, repro-bugs | Snapshot semantics modeled; raw computed function returned in getState_impl noted in JS verification (CE-5). |
| CORE-011 | snapshots | `src/core/store/engine.ts:602-645` | `getStateWithComputedUnwrapped_impl` | **not covered** | - | Dead/unreferenced helper getStateWithComputedUnwrapped_impl. |
| CORE-012 | snapshots | `src/core/store/engine.ts:487-522, 100-101` | `getTrap: getState / toJSON` | **not covered** | - | store.getState() / store.toJSON() serialization path not modeled. |
| CORE-013 | setState | `src/core/store/engine.ts:487-522` | `getTrap: setState` | **covered** | StoreCore, trace-validator, property-tests, repro-bugs | store.setState() exposure, bumpStoreGen in state.ts:151-153, and flushPendingComputedSubscribers in finally (get.ts:96). |
| CORE-014 | setState | `src/core/store/engine.ts:602-645` | `setState_impl` | **covered** | StoreCore, trace-validator, property-tests, repro-bugs | setState_impl ignores batching/STORE_QUIET (CE-8) and suffers stale-gen skip after nested write (CE-12). |
| CORE-015 | proxy get (root) | `src/core/store/engine.ts:487-522` | `getTrap: symbol passthrough` | **not covered** | - | Symbol key passthrough in getTrap. |
| CORE-016 | proxy get (root) | `src/core/store/engine.ts:487-522` | `getTrap: inst unset` | **not covered** | - | Initialization-only !inst guard in getTrap. |
| CORE-017 | proxy get (root) | `src/core/store/engine.ts:487-522` | `getTrap: ck computed keys` | **covered** | ComputedCore, trace-validator, property-tests, repro-bugs | Computed property evaluation and dep tracking on get. |
| CORE-018 | proxy get (root) | `src/core/store/engine.ts:487-522` | `getTrap: no signal` | **not covered** | - | Non-signal target/prototype property fallback in getTrap. |
| CORE-019 | proxy get (root) | `src/core/store/engine.ts:487-522` | `getTrap: computed stored in signal` | **covered** | ComputedCore, trace-validator, property-tests, repro-bugs | Computed stored in signal evaluated on get. |
| CORE-020 | proxy get (root) | `src/core/store/engine.ts:487-522` | `getTrap: dependency recording` | **covered** | StoreCore, trace-validator, property-tests, repro-bugs | Dependency recording on get; includes foreign ._j tracker registration (get.ts:133-138, PR107-P4). |
| CORE-021 | proxy get (root) | `src/core/store/engine.ts:487-522` | `getTrap: makeReactive return` | **not covered** | repro-bugs (CE-12) | Top-level object/array wrapping via makeReactive not modeled in TLA+; nested write + setState tested in CE-12. |
| CORE-022 | proxy handler | `src/core/store/engine.ts:468-570` | `createProxyHandler root traps` | **partly covered** | StoreCore, trace-validator | Root get/set/delete traps covered; has/ownKeys/getOwnPropertyDescriptor not modeled. |
| CORE-023 | nested proxies | `src/core/store/engine.ts:468-570` | `rootKeyOf` | **not covered** | repro-bugs (CE-12) | Nested object path -> rootKeyOf resolution not modeled in TLA+. |
| CORE-024 | nested proxies | `src/core/store/engine.ts:468-570` | `notifyRootKeySubscribers` | **not covered** | repro-bugs (CE-12) | notifyRootKeySubscribers bubbling not modeled in TLA+; probed in CE-12. |
| CORE-025 | nested proxies | `src/core/store/engine.ts:468-570` | `makeReactiveImpl: guards and cache` | **not covered** | - | Nested proxy WeakMap cache (keyed by raw object) and non-plain-object guards (Date/Map/class) not yet modeled. |
| CORE-026 | nested proxies | `src/core/store/engine.ts:468-570, 170-179` | `makeReactiveImpl: nested signals` | **not covered** | - | Nested per-property signals not yet modeled. |
| CORE-027 | nested proxies | `src/core/store/engine.ts:468-570` | `nested get: array mutators` | **not covered** | - | Array mutator interception (push/pop/splice/etc.) not yet modeled (array length computed freshness tracked in #120/#121). |
| CORE-028 | nested proxies | `src/core/store/engine.ts:468-570` | `nested get: property` | **not covered** | - | Nested get trap (including nested computed); includes foreign ._j tracker registration (182-188, PR107-P4). |
| CORE-029 | nested proxies | `src/core/store/engine.ts:468-570` | `nested set` | **not covered** | repro-bugs (CE-12) | Nested set trap not yet modeled in TLA+; nested replace computed freshness tracked in #120/#121. |
| CORE-030 | nested proxies | `src/core/store/engine.ts:468-570` | `nested deleteProperty` | **not covered** | - | Nested deleteProperty trap, split into deep vs depth-1 paths on f4c60f9 (PR107-P15). |
| CORE-031 | nested proxies | `src/core/store/engine.ts:468-570` | `nested has / ownKeys / getOwnPropertyDescriptor` | **not covered** | - | Nested has/ownKeys/getOwnPropertyDescriptor traps not yet modeled. |
| CORE-032 | nested proxies | `src/core/store/engine.ts:468-570` | `makeReactiveImpl: eager nested signal init` | **not covered** | - | Eager nested signal initialization not yet modeled. |
| CORE-033 | nested proxies | `src/core/store/engine.ts:447-456` | `getRawValue / shallowClone / isPlainObject / arrayMutatorMethods` | **not covered** | - | Proxy helper utilities (getRawValue, shallowClone, isPlainObject). |
| CORE-034 | proxy set (root) | `src/core/store/engine.ts:523-545` | `setTrap: dev serializable check` | **not covered** | - | Dev-only serializable check on setTrap. |
| CORE-035 | proxy set (root) | `src/core/store/engine.ts:523-545` | `setTrap: settable computed key, batch` | **not covered** | - | Settable computed assignment during batch not yet modeled. |
| CORE-036 | proxy set (root) | `src/core/store/engine.ts:523-545` | `setTrap: batched regular key` | **covered** | StoreCore, ComputedCore, MultiStoreBatch, trace-validator, property-tests | Batched regular key set updates signal immediately and defers notify; includes tombstone revive (71-78) and queueStoreTrackersForKey (92). |
| CORE-037 | proxy set (root) | `src/core/store/engine.ts:523-545`, `src/batch/index.ts:8-48` | `STORE_QUIET check on notify` | **covered** | StoreCore, MultiStoreBatch, trace-validator, repro-bugs | STORE_QUIET save/restore semantics. |
| CORE-038 | proxy set (root) | `src/core/store/engine.ts:523-545` | `setTrap: computed key, non-batch` | **not covered** | - | Settable computed / replacing computed key outside batch not yet modeled. |
| CORE-039 | proxy set (root) | `src/core/store/engine.ts:523-545` | `setTrap: regular key, non-batch` | **covered** | StoreCore, ComputedCore, MultiStoreBatch, trace-validator, property-tests | Regular key non-batch write, Object.is check, signal write; includes tombstone revive (71-78) and computed assignment (83-88). |
| CORE-040 | proxy set (root) | `src/core/store/engine.ts:523-545` | `setTrap: notify` | **partly covered** | StoreCore, trace-validator, property-tests (PBT-2), repro-bugs | Post-write notify modeled; first-write double-notify (gen 0->1 bump order) caught by JS verification & PBT-2. |
| CORE-041 | delete (root) | `src/core/store/engine.ts:546-558` | `deletePropertyTrap: batch` | **not covered** | - | Batched deletePropertyTrap not modelled in TLA+; keeps tombstoned signal __del (25) and calls queueStoreTrackersForKey (34). |
| CORE-042 | delete (root) | `src/core/store/engine.ts:546-558` | `deletePropertyTrap: existing key` | **partly covered** | StoreCore, trace-validator (S10), repro-bugs (CE-13) | Non-batch root key delete modeled for subscribers; keeps tombstoned signal __del (25) for computed rebind (CE-13 fixed on f4c60f9). |
| CORE-043 | delete (root) | `src/core/store/engine.ts:546-558` | `deletePropertyTrap: unknown key` | **not covered** | - | Deleting unknown key fallback. |
| CORE-044 | other traps | `src/core/store/engine.ts:559-569` | `hasTrap` | **not covered** | - | Root hasTrap. |
| CORE-045 | other traps | `src/core/store/engine.ts:559-569` | `ownKeysTrap` | **not covered** | - | Root ownKeysTrap. |
| CORE-046 | other traps | `src/core/store/engine.ts:559-569` | `getOwnPropertyDescriptorTrap` | **not covered** | - | Root getOwnPropertyDescriptorTrap. |
| CORE-047 | subscriptions | `src/core/store/engine.ts:602-632` | `subscribe_impl: setup` | **covered** | StoreCore, trace-validator, property-tests | subscribe_impl setup of active, sd, busy, cbs. |
| CORE-048 | subscriptions | `src/core/store/engine.ts:602-632` | `trackingCallback` | **partly covered** | StoreCore, trace-validator, property-tests (PBT-2), repro-bugs (CE-12, CE-14) | trackingCallback: busy -> queue __rq (161-163), __gen dedupe only when STORE_SNAP set, not __fxn, gen != 0 (167), one follow-up re-notify (187-197). |
| CORE-049 | subscriptions | `src/core/store/engine.ts:602-632` | `subscribe_impl: initial call` | **covered** | StoreCore, trace-validator, repro-bugs (CE-9, CE-11) | Initial synchronous call wrapped in try/catch/finally on f4c60f9; on error the subscriber is unsubscribed and the error rethrown (292-294). CE-9 fixed. |
| CORE-050 | subscriptions | `src/core/store/engine.ts:602-632` | `subscribe_impl: skipInitialCall` | **covered** | StoreCore, trace-validator (S8), property-tests (PBT-7), repro-bugs (CE-10) | skipInitialCall adds the subscriber to globals (279-282), so later writes notify it. CE-10 fixed. |
| CORE-051 | subscriptions | `src/core/store/engine.ts:602-632` | `unsubscribe` | **covered** | StoreCore, trace-validator (S1, S11, S12), property-tests (PBT-1) | Unsubscribe cleanup verified by TLC (PASS) and 200 fast-check runs (PASS). |
| CORE-052 | subscriptions | `src/core/store/engine.ts:602-632` | `notifySubscribersForProxySet` | **covered** | StoreCore, trace-validator, property-tests | notifySubscribersForProxySet dep + global dispatch and busy/active filtering. |
| CORE-053 | subscriptions | `src/core/store/engine.ts:602-632` | `notifyOne: global value check with nested writes` | **partly covered** | StoreCore, trace-validator | Object.is(current, previous) check for globals modeled for primitive values; nested object reference identity not modeled. |
| CORE-054 | subscriptions | `src/life-cycle/on-update.tsx:1-16` | `onUpdate` | **not covered** | - | onUpdate lifecycle helper not modeled. |
| CORE-055 | batching | `src/core/store/engine.ts:354-381, 27-29` | `batchStack / isBatchActive` | **covered** | StoreCore, MultiStoreBatch, trace-validator, property-tests (PBT-6), repro-bugs (CE-1, CE-2) | Global batchStack and global isBatchActive() cross-store interference. |
| CORE-056 | batching | `src/core/store/engine.ts:354-381` | `recordBatchChange` | **covered** | StoreCore, MultiStoreBatch, trace-validator | recordBatchChange into top global batch frame. |
| CORE-057 | batching | `src/core/store/engine.ts:354-381` | `resetBatchState` | **not covered** | - | Test-only resetBatchState / clearBatchStack. |
| CORE-058 | batching | `src/batch/index.ts:8-48` | `flushOuterBatchNotifications` | **covered** | StoreCore, ComputedCore, MultiStoreBatch, trace-validator, property-tests (PBT-3, PBT-5), repro-bugs (CE-3, CE-5, CE-6) | flushOuterBatchNotifications order (markAllComputedDirty -> getState -> flushDeferred -> notify all active). |
| CORE-059 | batching | `src/batch/index.ts:8-48` | `batch (jods/batch)` | **covered** | StoreCore, MultiStoreBatch, trace-validator, property-tests (PBT-3, PBT-6), repro-bugs (CE-1, CE-6, CE-7) | store.batch() nesting, throwing-batch notify before rethrow (CE-7), cross-store stuck STORE_QUIET (CE-1). |
| CORE-060 | batching | `src/batch/index.ts:8-48` | `beginBatch` | **covered** | StoreCore, ComputedCore, MultiStoreBatch, trace-validator | Manual beginBatch(). |
| CORE-061 | batching | `src/batch/index.ts:8-48` | `commitBatch` | **covered** | StoreCore, ComputedCore, MultiStoreBatch, trace-validator | Manual commitBatch(). |
| CORE-062 | batching | `src/batch/index.ts:8-48` | `applyBatchedChanges` | **partly covered** | StoreCore, ComputedCore, trace-validator | applyBatchedChanges flush path covered; settable computed deferred setter not yet modeled. |
| CORE-063 | batching | `src/batch/index.ts:8-48` | `batchContext (jods/batch entry)` | **covered** | StoreCore, MultiStoreBatch, trace-validator, property-tests | Non-enumerable batch/beginBatch/commitBatch methods on proxy target. |
| CORE-064 | computed | `src/core/store/engine.ts:669-751` | `computed` | **covered** | ComputedCore, trace-validator (C1-C6), property-tests (PBT-5), repro-bugs (CE-3, CE-4) | computed() memoization, lazy evaluation, dirty flag, chaining. |
| CORE-065 | computed | `src/core/store/engine.ts:669-751` | `computed.markDirty` | **covered** | ComputedCore, trace-validator (C3, C4), property-tests (PBT-5), repro-bugs (CE-3, CE-4) | markDirty early return when isSignalNotificationDeferred() -> stale c2 after batch (CE-3, #120/#121/#123). |
| CORE-066 | computed | `src/core/store/engine.ts:669-751` | `computed getter: context` | **not covered** | - | computed getter `this` / GLOBAL_ROOT / storeRef context resolution. |
| CORE-067 | computed | `src/core/store/engine.ts:669-751` | `computed getter: subscriber registration` | **covered** | ComputedCore, trace-validator | Outer subscriber registration on computed getter. |
| CORE-068 | computed | `src/core/store/engine.ts:669-751` | `computed getter: recompute loop` | **partly covered** | ComputedCore, trace-validator | Recompute on dirty modeled; MAX_RECOMPUTE_LOOPS=5 self-invalidating loop cap not modeled. |
| CORE-069 | computed | `src/core/store/engine.ts:669-751` | `markComputedDirty` | **not covered** | - | Explicit markComputedDirty() helper. |
| CORE-070 | computed | `src/core/computed-value.ts:1-33` | `isComputed` | **covered** | ComputedCore, trace-validator | isComputed runtime check. |
| CORE-071 | computed | `src/core/computed-value.ts:1-33` | `markAllComputedDirty` | **covered** | ComputedCore, trace-validator (C3, C4), repro-bugs (CE-3, CE-5) | markAllComputedDirty running before flushDeferredSignalNotifications. |
| CORE-072 | computed | `src/history/core.ts:23-32` | `registerComputedDefinition / setComputedRegisterHook` | **covered** | HistoryCore | History computed registration hook; modeled by HistoryCore (AssignComputed registration). |
| CORE-073 | computed registry (history) | `src/history/core.ts:244-247` | `recordComputedDefinition / getComputedDefinition / setNestedValue / history index` | **covered** | HistoryCore | computed-registry.ts used by history time travel; modeled by HistoryCore (registry stamping, lookup, restore). |
| CORE-074 | json | `src/json/index.ts:33-128` | `json` | **not covered** | - | json() snapshot API (PR #209 / #203 adds refreshComputed/readComputed at lines 24-32, 90-103; verified by PBT-9; TLA+ model planned for next phase). |
| CORE-075 | json | `src/json/index.ts:33-128` | `buildStoreSnapshot` | **not covered** | - | buildStoreSnapshot (used by json(); tracks computedPaths). |
| CORE-076 | json | `src/json/index.ts:34-54` | `deepClone` | **not covered** | - | deepClone (used by json(); records nested computed paths). |
| CORE-077 | diff | `src/diff/index.ts:1-14` | `diff` | **not covered** | - | diff() API + optional `jods/diff` entry (PR #593; planned for next phase). |
| CORE-078 | diff | `src/diff/index.ts:1-12, 82-114, 116-142, 144-166` | `eq / walk / arr / obj` | **not covered** | - | deepEqual / createDiff / createArrayDiff / createObjectDiff. |
| CORE-079 | dev checks | `src/core/store/serializable.ts:1-161` | `checkStoreStateSerializable / walk` | **not covered** | - | Dev-only checkStoreStateSerializable. |
| CORE-080 | test hooks | `src/test/engineTestUtils.ts` | `activeTestHooks` | **not covered** | - | Dev-only activeTestHooks harness. |

## History inventory items (line numbers @ e434023bb; TLC mode main = e434023bb behaviour)

| ID | Source (`file:lines`) | Status | Notes |
|---|---|---|---|
| HIST-081 | `src/history/index.ts:1-30` | **partly covered** | history() installs registry hook; re-export only. |
| HIST-082 | `src/history/core.ts:40-128` | **covered** | Init (reads `store.getState()` before `isTimeTraveling` guard at line 81; `watchWrites` at 126) |
| HIST-083 | `src/history/core.ts:163-352` | **covered** | Write/Tick (`scheduleCapture`, `flushPendingCapture`, `cancelPendingCapture`, `captureCurrentState`, `addEntry`, truncate, pre-trim index, maxEntries trim) |
| HIST-084 | `src/history/core.ts:243-296` | **covered** | Travel (flushes pending throttle, sync `isTimeTraveling = false` in `finally` at line 290), Unlock (historical modes) |
| HIST-085 | `src/history/core.ts:420-453` | **covered** | Travel (restoreComputedProperties) |
| HIST-086 | `src/history/core.ts:515-612`, `src/history/pulse.ts:1-68` | **covered** | Back, Forward, Clear (flushes pending throttle), Destroy (cancels pending throttle) |
| HIST-087 | `src/history/test-adapter.ts:1-185` | **not covered** | Test-only adapter. |
| HIST-088 | `src/history/types.ts:1-25` | **partly covered** | throttleMs (#116 / #147) coalescing, navigation/clear flush, and destroy cancel modeled on main @ `cdc267c0`. |

## PR #107 behaviors (line numbers @ e434023bb; TLC mode main = e434023bb behaviour)

Behaviors added or changed by PR #107. Status is honest: `partial` means some model touches the surrounding behavior; `uncovered` means no model covers it.

| ID | Behavior | Location @ fc01b76f | Status | Notes |
|---|---|---|---|---|
| PR107-P1 | retrack / restorePrev / detachFx: deps re-collected on every notification; previous own deps and foreign _fx restored on throw; no revival if unsubscribed during run | `src/core/store/engine.ts:602-632, 77-95, 46-57`: retrack (98-156), restorePrev (78-96), detachFx (47-58) | **partial** | StoreCore and DynamicDeps model conditional re-tracking on notification; throw-restore and foreign _fx handling are not modelled. |
| PR107-P2 | Empty-read rules: __g (getState read) promotes to global; prior deps restored for deferred UI; snapshot-style subscriber with computed-only _fx becomes global; foreign-only fx never globalizes | `src/core/store/engine.ts:602-632`: retrack empty-read rules (127-155), isSnapshotStyleSubscriber (42-44); get.ts:58-69 (__g) | **uncovered** | Not modelled. |
| PR107-P3 | trackingCallback: busy -> queue __rq; __pc cleared; __gen dedupe only when STORE_SNAP set, not __fxn, gen != 0; ownedSnap cleared in finally; one follow-up re-notify guarded by __rd; __gen refreshed at end | `src/core/store/engine.ts:602-632`: trackingCallback (158-201) | **partial** | StoreCore models busy/__rq re-entrant follow-up for key-tracking subscribers; NestedAndNotify models __gen dedupe. Other details not modelled. |
| PR107-P4 | Foreign wrapper __fw sets __fxn around the call; foreign ._j trackers register __fw on top-level and nested signals and record _fx | `src/core/store/engine.ts:602-632`: __fw wrapper (204-211); get.ts:135-140; proxy.ts:190-205 | **uncovered** | Cross-store computed/subscriber tracking not modelled. |
| PR107-P5 | Initial subscribe call in try/catch/finally; on error unsubscribe and rethrow; skipInitialCall adds to globals | `src/core/store/engine.ts:602-632`: subscribe_impl initial call (254-296); connect-time subscriber bag 242-253 | **partial** | StoreCore models the fixed leak behaviour (SubscribeThrows) and skipInitialCall -> globals. |
| PR107-P6 | unsubscribe removes callback and __fw from every signal and detaches _fx | `src/core/store/engine.ts:602-632`: unsubscribe (216-240) | **partial** | StoreCore models unsubscribe of own-store deps/globals; foreign _fx/__fw cleanup not modelled. |
| PR107-P7 | notifySubscribersForProxySet: active.size === 0 still flushes __pc; notifyOne isolates errors and rethrows first; flushes __pc trackers; STORE_SNAP cleared in finally | `src/core/store/engine.ts:602-632`: notifySubscribersForProxySet (300-399) | **partial** | Dep + global dispatch modelled by StoreCore; __pc flushing and error isolation not modelled. |
| PR107-P8 | New export queueStoreTrackersForKey: peer-store writes inside another store's batch queue this store's trackers | `src/core/store/engine.ts:602-632`: queueStoreTrackersForKey (406-419); callers set.ts:92, delete.ts:34, proxy.ts:74 | **partial** | MultiStoreBatch models the CE-2 fix outcome (peer write notified at outer commit), not the queue itself. |
| PR107-P9 | New pending set pendingComputedStoreTrackers; queuePendingCallback, flagPendingComputedSubscriber, flushPendingComputedSubscribers | `src/core/store/engine.ts:105-289,62,64,70,73,79,99`: signalDeferral.c (14-24), queuePendingCallback (62-64), flagPendingComputedSubscriber (70-73), flushPendingComputedSubscribers (79-99); flushDeferred 125-139, reset 145-149 | **partial** | ComputedCore models dirty propagation through batches on f4c60f9; the pending-set mechanics are not modelled. |
| PR107-P10 | signal.read skips ._j store trackers; write force flag N (revive after delete); mid-batch __m markDirty runs synchronously, others queued | `src/core/store/engine.ts:105-289, 168-190`: createSignal read (160-166), write (168-190) | **uncovered** | Not modelled. |
| PR107-P11 | computed.markDirty flags ._j trackers __pc instead of calling them; deferred non-__m skipped; snapshot iteration; _c tag; getter records ._j into _fx; __miss keeps computed dirty | `src/core/store/engine.ts:669-751`: computed / markDirty / getter (86, 99-122, 133-144, 152-176); get.ts:109 (__miss) | **partial** | ComputedCore models dirty marking; __pc/__miss details not modelled. |
| PR107-P12 | markComputedDirty flushes __pc after the direct call | `src/core/store/engine.ts:669-751`: markComputedDirty (42-64) | **uncovered** | Not modelled. |
| PR107-P13 | Delete keeps tombstoned signal (__del) for computed rebind; revive clears __del and sets N; has/ownKeys/getState skip __del | `src/core/store/engine.ts:546-558`: delete tombstones (25); revive set.ts:74-78; state.ts:90-114; skip __del other.ts:16,30,47; state.ts:29,60 | **partial** | CE-13 (delete leaves computed stale) no longer reproduces on f4c60f9 and DeleteRefreshesComputed passes; tombstone mechanics not modelled directly. |
| PR107-P14 | setState flushes __pc in finally; getState marks __g | `src/core/store/engine.ts:487-522`: setState (75-98, flush 96), getState (58-69, __g at 65) | **uncovered** | Not modelled. |
| PR107-P15 | Nested delete split into deep vs depth-1 paths; nested quiet/batch path queues trackers; nested notify no longer returns early when active.size === 0 | `src/core/store/engine.ts:468-570`: nested deleteProperty (263-282), notifyRootKeySubscribers (54-80, queue at 74) | **uncovered** | Nested proxies not modelled. |
| PR107-P16 | Batch flush no longer skips busy subscribers | `src/batch/index.ts:8-48`: flushOuterBatchNotifications (66-100) | **uncovered** | Not modelled. |
| PR107-P17 | element connectedCallback paints inside subscribe (no first-flag) | `src/element/index.ts:340-502`: connectedCallback (292-351), _paint (366-422); subscriber-bag.ts (32-41, 43-65) | **partial** | Since PR #108 (merged in 9cd55ec), connectedCallback collects the connect-time subscriptions in a subscriber bag and calls _paint() once after subscribing. ElementBinding is a regression sketch: on mode main it now records one initial paint and no stale branch paints. |

## Source Behavior NOT Yet Modeled in TLA+

The following `src/core` behaviors are explicitly out of scope for this first verification pass and should be modeled next:
1. **Nested object & array proxies** (`CORE-021`, `CORE-023`-`CORE-033`): `makeReactiveImpl`, `proxiedCache` WeakMap keyed by raw object, array mutators (`push`/`pop`/`splice`/etc.), nested computed properties, nested `deleteProperty`, and non-reactive types (`Date`, `Map`, `Set`, class instances).
2. **Settable computeds & computed replacement** (`CORE-035`, `CORE-038`, `CORE-062`): deferred setter execution during `applyBatchedChanges` and runtime replacement of computed keys.
3. **Batched `deleteProperty`** (`CORE-041`): `queueSignalSubscribers` during batched delete.
4. **Computed self-invalidation loop cap** (`CORE-068`): `MAX_RECOMPUTE_LOOPS = 5` in `computed.ts`.
5. **`json()` snapshot & `STORE_NESTED` cache invalidation** (`CORE-004`, `CORE-074`-`CORE-076`) and **`diff()`** (`CORE-077`-`CORE-078`).
6. **Non-core / outer modules**: `persist`, `sync`, `stream`, `jods/html` / `jods/html/hydrate` (`src/html/`), `jods/element` (only `connectedCallback` partly via ElementBinding; `ancestor()` in `src/element/ancestor.ts`, PR #586, is unmodeled), `react`, `preact`, `remix`. `src/history` is modeled by HistoryCore (see limits above).
7. **PR #107 mechanisms** listed as `uncovered` in the PR #107 table above.

---

## Model Permutations -> Source Code (line numbers @ e434023bb; TLC mode main = e434023bb behaviour)

Outcomes are stated for TLC mode `main` (which models `main` @ fc01b76f) and, where relevant, the earlier baseline `main_e857da1`. Line numbers are a8e0affb.

| Model | Permutation / Interleaving | Source (`file:lines` @ fc01b76f) | Property / Outcome | Bug Ref |
|---|---|---|---|---|
| `StoreCore.tla` | `SubscribeThrows -> idle` | `src/core/store/engine.ts:602-632 (initial call in try/catch/finally on f4c60f9; leak only on main_e857da1)` | CleanFlagsWhenIdle (FAIL on main_e857da1; PASS on main) | ISSUE-95-3 / CE-9 |
| `StoreCore.tla` | `BeginBatch -> EndBatchNormal (0 writes)` | `src/batch/index.ts:8-48 (flushOuterBatchNotifications)` | NoSpuriousEmptyBatchNotify (FAIL on main_e857da1 and main) | ISSUE-105-BATCH-OVERNOTIFY / CE-6 |
| `StoreCore.tla` | `BeginBatch -> ProxyWriteInsideBatch -> EndBatchThrows` | `src/batch/index.ts:8-48 (error path flushes pre-throw writes)` | NoNotifyOnThrowingBatch (FAIL - documented behavior / doc clarification per docs/docs/batch.md, not a bug) | FV-CE-7 |
| `StoreCore.tla` | `BeginBatch -> SetStateCall -> EndBatchNormal` | `src/core/store/engine.ts:602-645 (setState_impl ignores batching)` | NoNotifyInsideBatch (FAIL on main_e857da1 and main) | FV-CE-8 |
| `StoreCore.tla` | `SubscribeSkipInitial -> ProxyWriteOutsideBatch` | `src/core/store/engine.ts:602-632 (skipInitialCall adds to globals on f4c60f9)` | LatestStateWhenIdle (FAIL on main_e857da1; PASS on main, CE-10 fixed) | ISSUE-84-SKIP / CE-10 |
| `ComputedCore.tla` | `ReadC1 -> BeginBatch -> WriteX -> ReadC1` | `src/core/store/engine.ts:105-289 (signal write), src/core/store/engine.ts:669-751 (markDirty)` | C1FreshMidBatch (FAIL on main_e857da1; PASS on main) | ISSUE-120-1 / CE-4 |
| `ComputedCore.tla` | `ReadC2 -> BeginBatch -> WriteX -> CommitBatch -> ReadC2` | `src/batch/index.ts:8-48, src/core/computed-value.ts:1-33` | C2FreshOutsideBatch (FAIL on main_e857da1; PASS on main) | ISSUE-120-1 / CE-3 |
| `MultiStoreBatch.tla` | `StartBatch(A) -> StartBatch(B) -> EndBatch(B) -> EndBatch(A) -> WriteStore(B)` | `src/core/store/engine.ts:354-381, src/batch/index.ts:8-48 (global batchStack, STORE_QUIET stuck true)` | NoStuckQuietFlag (FAIL on main_e857da1 and main; CE-1 partly fixed) | FV-CE-1 |
| `MultiStoreBatch.tla` | `StartBatch(A) -> WriteStore(B) -> EndBatch(A)` | `src/core/store/engine.ts:354-381, 27-29, src/batch/index.ts:8-48 (global isBatchActive); subscription.ts:393-406 (queueStoreTrackersForKey)` | AllStoresNotifiedWhenIdle (FAIL on main_e857da1 for CE-2; FAIL on main because of remaining CE-1, not CE-2) | FV-CE-2 |
| `NestedAndNotify.tla` | `BeginBatch -> ProxyWriteCount(1) -> ProxyWriteCount(2) -> CommitBatch` | `src/batch/index.ts:8-48, src/core/store/engine.ts:105-289` | BatchCoalescesToSingleNotify (FAIL on pre_77; PASS on main_e857da1 & fixed) | ISSUE-70 |
| `NestedAndNotify.tla` | `NestedWrite(1)` | `src/core/store/engine.ts:468-570, src/core/store/engine.ts:602-632` | WholeStoreNotifiedOnNestedWrite (FAIL on pre_79; PASS on main_e857da1 & fixed) | ISSUE-72 |
| `NestedAndNotify.tla` | `NestedWrite(1) -> SetStateCount(1)` | `src/core/store/engine.ts:602-645 (bumpStoreGen ordering), src/core/store/engine.ts:602-632` | SetStateNotifiesAfterNestedWrite (FAIL on main_e857da1; PASS on main and fixed) | FV-CE-12 |
| `NestedAndNotify.tla` | `Init (storeGen=0) -> ProxyWriteCount(1)` | `src/core/store/engine.ts:602-632 (__gen dedupe), src/core/store/engine.ts:523-545` | AtMostOneNotifyPerWrite (FAIL on main_e857da1; PASS on main and fixed) | ISSUE-84-DOUBLE / PBT-2 |
| `DynamicDeps.tla` | `SubscribeCond -> WriteA(1) -> WriteB(1)` | `src/core/store/engine.ts:602-632 (retrack)` | ConditionalDepNotifiesAfterBranchFlip (FAIL on main_e857da1; PASS on main and hypothetical_fix_all_95) | ISSUE-95-1 / CE-11 |
| `DynamicDeps.tla` | `SubscribeCond -> AddNewKeyC` | `src/core/store/engine.ts:523-545 (new key signal creation), src/core/store/engine.ts:602-632` | NewKeyNotifiesSubscriber (FAIL on main_e857da1 and main; PASS only on hypothetical_fix_all_95, which is not PR #107) | ISSUE-95-2 |
| `DynamicDeps.tla` | `SubscribeThrows -> ExternalReadB` | `src/core/store/engine.ts:602-632, src/core/store/engine.ts:105-127 (currentSubscriber, getCurrentSubscriber, setCurrentSubscriber; re-exported from signal.ts)` | NoLeakedTrackingAfterThrow (FAIL on main_e857da1; PASS on main and hypothetical_fix_all_95) | ISSUE-95-3 / CE-9 |
| `ComputedEdgeCases.tla` | `ReadCLen -> ArrayPush` | `src/core/store/engine.ts:468-570 (nested get: array mutators)` | ArrayLengthComputedFresh (FAIL on main_e857da1; PASS on fixed_pr121 & fixed_all) | ISSUE-120-2 |
| `ComputedEdgeCases.tla` | `ReplaceNestedWithComputed (-> DeleteX)` | `src/core/store/engine.ts:468-570 (nested set, computed assignment 214-218), src/core/store/engine.ts:546-558` | NestedComputedReplaceFresh (FAIL on main_e857da1 & on DeleteX in fixed_pr121; PASS on fixed_all) | ISSUE-120-3 |
| `ComputedEdgeCases.tla` | `ReadCDel -> DeleteX` | `src/core/store/engine.ts:546-558 (deletePropertyTrap)` | DeleteRefreshesComputed (FAIL on main_e857da1 & fixed_pr121; PASS on main and fixed_all) | FV-CE-13 |
| `ElementBinding.tla` | `Connect -> SwitchToHome -> WriteDetail` | `src/element/index.ts:340-412, 366-422 (connectedCallback, _paint)` | SingleInitialPaint (PASS on main since PR #108; FAIL on main_a2af28f and main_e857da1) & NoStaleBranchPaints (FAIL on main_e857da1; PASS on main) | ISSUE-105-ELEMENT-PAINT |
| `StoreCore.tla` | `SubscribeNormal(s1, key_a) -> ReentrantWriteStart(s1, a, 1) -> ReentrantWriteFinish(s1, a, 0)` | `src/core/store/engine.ts:602-632, 220-233 (__rq follow-up re-notify)` | LatestStateWhenIdle (PASS on main after modelling the follow-up re-notify; the earlier failure was a model artifact) | FV-CE-14 |

## Updates at `7ba791bd` (`jods@2.4.0`)

- `src/history/core.ts` (PR #116, `7a25a6c0`): `throttleMs` coalescing (`scheduleCapture`, `flushPendingCapture`, `cancelPendingCapture`), flush before `travelTo`/`back`/`forward`/`clear`, and cancel on `destroy` are now modeled in `HistoryCore.tla` mode `main` (pre-#116 behavior retained in `main_25abae0f`).
- `src/element/index.ts` (`jods@2.3.0`/`2.3.1`): `connectedCallback` (187-223) and `_paint` (234-258) line numbers refreshed; plain-object `static props` and dev-only deep-freeze (10-126) are currently unmodeled.
- `src/list/index.ts` (PR #112, `jods@2.4.0`): optional standalone keyed DOM reconciliation helper `reconcileList` (105 lines, 600 B cap, 0 core imports) added to inventory as unmodeled.

## Updates at `a8e0affb` (`jods@3.0.0`)

- `src/batch/index.ts` + `src/core/store/engine.ts:334-361` (PR #170, `8f45e4b8` & `dcefee27`): `store.batch`, `store.beginBatch`, and `store.commitBatch` moved off the store instance onto the optional `jods/batch` subpath entry (`batch(store, fn)`, `beginBatch(store)`, `commitBatch()`). Core keeps `src/core/store/engine.ts:334-361` (`Symbol.for("jods.bh")`) and `src/core/store/engine.ts:105-269` (`Symbol.for("jods.sd")`) on `globalThis` so mixed ESM/CJS loads share batch and deferral state. Single-realm runtime semantics are unchanged; all 139 TLC checks, 36/36 traces, 8/14 PBTs, 6/18 core repros, and 9/13 history repros match `a8e0affb`.
- `src/` folder cleanup (PR #170, `8f45e4b8`): `computed`, `diff`, `json`, `history`, and `life-cycle` moved out of `src/core/` to top-level `src/` folders. All inventory paths and line references above are refreshed to `a8e0affb`.

## Updates at `fc01b76f` (`jods@3.1.0`)

- `src/core/store/engine.ts:581-624` & `src/core/store/engine.ts:581-611` (PR #199 / #197, `8202c425`, `bf2bcfc5`, `bbb1f771`): added `snapshotForSubscriber` (`state.ts:76-101`) and `evaluatedWaveSnap` (`subscription.ts:43-72`) to evaluate tracked top-level `computed()` keys on `onUpdate`/`subscribe`/`setState` snapshots while keeping `getState()` raw. Resolves `CE-5` for subscriber snapshots; verified by `PBT-8`.
- `src/history/core.ts` (PR #198 / #196, `04d6d324`): removed `aliasArmed`/`observedState`/`sharesContainer` and aliased `prevState` comparison; `History` now compares `store.getState()` against detached `lastProcessedState` and deep-cloned `previousEntry.state`. Fixes `HIST-10`; verified by `PBT-H8`.
- `src/element/index.ts` (PR #190, `41d76587`): added `JodsElement.define(tag)` static registration helper (`155-159`, unmodeled convenience wrapper); `connectedCallback` (`192-228`) and `_paint` (`239-263`) line numbers refreshed.

## Updates at `2f11d16d` (`jods@3.1.1`)

- `src/history/core.ts` & `src/history/test-adapter.ts` (PR #206 / #201, `94119329`): `store.getState()` moved before the `isTimeTraveling` guard (`core.ts:72`), `lastProcessedState` refreshed after `restoreComputedProperties()` (`core.ts:283`), and `isTimeTraveling = false` cleared synchronously in `finally` (`core.ts:290`). Modeled in `HistoryCore.tla` via `SyncTimeTravelReset` (pre-#206 10 ms window preserved in `Mode = "main_fc01b76f"`). Fixes `HIST-1`; verified by `PBT-H5` (PASS), `PBT-H9` (PASS), and traces `H9`/`H12`.
- `src/json/index.ts` (PR #209 / #203, `8507da28`): added `readComputed` (`24-32`) and `refreshComputed` (`90-103`) to refresh cross-store `computed()` values on `STORE_GEN` cache hits while keeping cached root identity when unchanged. Line ranges for `CORE-074`..`CORE-076` refreshed; verified by `PBT-9`.
- `src/persist/utils.ts` (PR #212 / #204, `6f7c781d`) and `src/sync/{computed,core,patch}.ts` (PR #215 / #205, `0a618535`): persist metadata WeakMap + skip `computed()`, and sync skip `computed()` + `throttle: 0` array-deletion echo fix. Both remain outside current TLA+ model scope.

## Updates at `81a06e9c` (`jods@3.2.0`)

- `src/element/index.ts` (PR #217 / #213, `36c5088d`): added zero-config automatic store tracking in `JodsElement.render()` when no explicit `store`/`stores` callbacks are registered (`_paint` lines `264-277`, teardown in `_q` lines `163-170`, render subscriber stack `rs` at line `21`). `connectedCallback` (`197-234`) and `_paint` (`245-283`) line numbers refreshed; explicit multi-store binding remains modeled in `ElementBinding.tla` while auto-tracking fallback, `static props` + dev-only deep-freeze (`10-129`), and `static define()` (`158-162`) remain unmodeled.
- `src/core/store/engine.ts:581-624` & `src/core/store/engine.ts:466-501` (PR #221 / #218, `145f99a0`): moved `bumpStoreGen(sc)` into `setState_impl` (`state.ts:151-153`) before the subscriber notification loop so `json(store)` inside `subscribe()`/`onUpdate()`/`jods/persist`/`jods/history`/`jods/sync` sees the new generation instead of stale cached JSON. Line ranges for `CORE-003`, `CORE-012`..`CORE-014`, and `CORE-018`..`CORE-021` refreshed; verified by `PBT-10` (PASS, 200/200 runs).
- `formal/COVERAGE.md` & `formal/checkers/property-tests.mjs`: fixed `HistoryCore` `Init` row `addEntry` line reference (`61` -> `63`) and expanded `PBT-H9` to exercise `forward()` alongside `back()` and `travelTo(0)`.

## Updates at `cdc267c0` (`jods@3.3.0`)

- `src/persist/indexeddb.ts` (PR #237, `cc29673a`, `048265f1`, `630ee7b4`): added lean `jods/persist/indexeddb` subpath (1.2 kB cap), opening IndexedDB without a hardcoded version and closing connections on `versionchange`. Outside current TLA+ model scope.
- `src/persist/local.ts`, `src/persist/session.ts`, `src/persist/web-storage.ts`, `src/persist/utils.ts` (PR #234, `179ebbab`): added lean `jods/persist/local` and `jods/persist/session` subpaths, nested object/array merge preserving live `computed()` properties on load, and filtering of `__proto__`, `constructor`, and `prototype` keys during snapshot rehydration. Subpaths are outside current TLA+ model scope; rehydration safety is verified by `PBT-11` (PASS, 200/200 runs).
- `src/element/index.ts` (PR #225, `b4b30090`): added dev-only microtask warning in `JodsElement.define()` (`158-208`) when `define()` runs before `static props` or `static shadow` finishes initializing (outside TLA+ model scope). Refreshed `ElementBinding` line references: `connectedCallback` (`243-280`), `_paint` (`291-329`), `_q` (`209-216`), auto-tracking fallback (`310-323`), `subscriber-bag.ts` (`32-41, 43-65`), and `subscription.ts` (`280-286`).

## Updates at `97921d84` (`jods@3.4.0`)

- `src/history/core.ts` & `src/history/types.ts` (`fedcedab`, `86ecfa16`, `84e9e418`, `08debdda`, `37157624`): made `canBack`, `canForward`, `currentIndex`, and `entries` reactive getters (`503-562`) with a pre-notify live write hook (`watchWrites`/`commitLive`/`replaceOpen` `163-215`, `armRecordSub` `153-161`, `unwatchWrites` `615-626`) so same-store subscribers see fresh navigation state once per store write and mixed history readers notify `computed()` and record nested writes. Reactive navigation tracking is outside current `HistoryCore.tla` scope; verified by `PBT-H10` (PASS, 200/200 runs). Refreshed `HIST-082`..`HIST-086` and `HistoryCore` action table line ranges.
- `src/element/index.ts` (`dbaa9e4f`, `3848d44b`, `a1c1210a`, `826842df`, `f1a552b3`): added `static hydrate` first-connect skip + dirty tracking (`setAttribute 281-284`, `connectedCallback 338-350`, `update 352-365`, `_paint 379`), open Declarative Shadow DOM dev warning (`295-302`), and `Node`/`Node[]`/`null`/`false` render mounting (`_paint 378-396`). All are outside `ElementBinding.tla` scope; refreshed `ElementBinding` line references (`connectedCallback 292-351`, `_paint 366-422`, `_q 254-261`, `static define 203-253`, auto-tracking fallback `403-416`, `subscription.ts 284-289`).
- `src/core/store/engine.ts:427-436`, `delete.ts`, `subscription.ts`, & `src/diff/index.ts` (`a7370b0b`, `d7f10f1e`, `71d460a9`): added `pruneIdleTombstones` (`helpers.ts:31-46`, called from `delete.ts:35,41` and `subscription.ts:276`) to drop idle `__del` tombstones while retaining tombstones held by signal subscribers or `sd`, and rewrote `diff()` (`eq 26-75`, `walk 82-114`, `arr 116-142`, `obj 144-166`) with ancestor-pair cycle detection so shared DAG references are compared. Verified by `PBT-12` (PASS, 200/200 runs); refreshed `CORE-041`..`CORE-043`, `CORE-051`, `CORE-077`, `CORE-078`.
- `src/core/store/engine.ts:581-624` & `src/core/store/engine.ts:466-501` (`68600702`): `setState_impl` (`107-215`) now syncs writes onto the proxy `target` via `Reflect.set` (`151, 166`) and warns in dev when ignoring a read-only computed key (`128-142`). Verified by `PBT-12` (PASS, 200/200 runs); refreshed `CORE-003`, `CORE-010`..`CORE-014`.
- `src/core/store/types.ts`, `src/core/store/index.ts`, `src/h/index.ts` (`c625955f`, `125e69f4`): exported `StoreData<T>`, readonly required computed keys, and inferred `h()`/`JodsElement` root types (type-level only; outside TLA+ runtime scope).

## Updates at `6cd65753a` (`jods@4.9.1`)

- Re-pinned `formal/` to `6cd65753af95eee1eff18648b6a2286ed634f6b3` (`jods@4.9.1`, Release PR #529) and refreshed drifted `src/` line references (including `src/diff/walk.ts` and `src/life-cycle/on-update.tsx`).
- Updated TLA+ mode `main` for three bugs fixed since `3.4.0` while preserving `main_97921d84` for pre-fix comparison: `MultiStoreBatch.tla` (`CE-1`, `e3965a5f`/`19e47849`), `StoreCore.tla` (`CE-8`, PR #323 / `f2956b61`), and `DynamicDeps.tla` (`BUG-95-2`, PR #314 / `26285272`).
- Cross-reference: `formal/protocols/` (added in PRs #295, #361, #406, #437, #512) now provides CI-replayed TLA+ models for `jods/sync` (`SyncPeers`, `SyncList`), `jods/persist` and `jods/persist/local` (`PersistTabs`, `PersistVersions`, `PersistSync`), and `LazyCore`.
- Added 5 `fast-check` PBTs (`PBT-H11` `undo()`/`redo()` #424/#455, `PBT-13` store-in-store #444, `PBT-14` global subscriber #499, `PBT-15` `batch()` cleanup #528, `PBT-H12` `Date`/`Map`/`Set` undo #494).
- Still outside legacy `formal/tla/` scope (honest limits): `#501` concurrent list merge in `jods/persist/local` (tested by `formal/protocols/checkers/random-tabs.mjs`), `#522` Back-button / bfcache persistence, `#473`/`#476` typing undo coalescing in form fields, `#490` cross-tab history as one undo step, `#432` subscriberless computed reading history, `#448`/`#491`/`#495` sync fanout/`BroadcastChannel`/list-to-object, and `#459` core/element/html size refactor.

## Updates at `9ebb87513` (`jods@4.10.0`)

- Re-pinned `formal/` to `7c170c466472da1be4d6cf8150eff4f88c756f2a` (`jods@4.10.0`, Release PR #539) and refreshed `src/element/index.ts` line references (`connectedCallback` 338-410, `_paint` 426-500, PR #537 SSR hydrate adoption 439-454).
- `src/core/`, `src/batch/`, and `src/history/` had zero changes in `4.10.0`; all 152 TLC checks, 36/36 traces (158 JS transitions), 24/27 PBTs, 2/18 core reproductions, and 6/13 history reproductions match `6cd65753a`.

## Updates at `7c170c466` (`jods@5.0.1`)

- **Read-log core consolidation (PR #530 `4978e8dec`, Release PR #550 `efe7193c4` + PR #552 `d6d2e5bd8` (`perf(json)` + getter `this` fix in `src/json/index.ts:33-128`) + Release PR #554 `7c170c466`):** consolidated the 12 legacy 4.x `src/core/store/*` and `src/core/*-hook*.ts` files into `src/core/store/engine.ts` (721 lines), replaced the legacy 4.x computed-registry module with per-entry `this.places` WeakMap in `src/history/core.ts`, and removed `store.setState()`, `(state, previous)` callback args, `history` `back/forward/canBack/canForward` aliases, and `jods/remix` + `jods/react-router`.
- **Semantic TLA+ updates:** `StoreCore.tla` (`CE-6` fixed on `main`), `MultiStoreBatch.tla` (added `ThrowOuterBatch` + `NoLeakedCrossStoreBatch` modeling open bug `FV-500-1`), and `HistoryCore.tla` (per-entry `this.places` fixing `HIST-3,4,5,7,9`; `HIST-2,6` still open). Historical `main_9ebb8751` mode preserves 4.10.0 counterexamples.
- **Verification:** TLC 164 checks (112 pass, 52 fail), trace validation 37/37 admitted (162 transitions, 0 diverged), property-tests 26/29 passed (3 expected failures: `PBT-H3`, `PBT-H4`, `PBT-17`), `repro-bugs` 2/20 (`CE-7` doc behavior + `FV-500-1`), `repro-history` 2/13 (`HIST-2`, `HIST-6`).

### Updates at `8482c1d9d` (`jods@5.0.2`, Release PR #560)

- **Cross-store throwing batch fix (PR #559 `90da6a290`):** `src/batch/index.ts:31-48` (specifically lines `39-40`: `if (failed) while (batches.length > at) close();`) fixes `FV-500-1`. `MultiStoreBatch.tla` `Mode = "main"` now passes all 4 invariants including `NoLeakedCrossStoreBatch`; historical `Mode = "main_7c170c46"` preserves the `jods@5.0.1` counterexample.
- **Other `5.0.2` changes audited:** PR #558 `16905255c` (`src/core/store/engine.ts:518`, `src/diff/walk.ts:25,30,85` [file now 91 lines], `src/json/index.ts:36,55,75,107`, `src/life-cycle/on-update.tsx:12`) and PR #564 `4f47328c1` (`src/persist/local.ts` `put()` helper and deferred `clash` calculation; `random-tabs.mjs --self-test` passes 3600/3600).
- **Verification:** TLC 168 checks (116 pass, 52 fail), trace validation 37/37 admitted (162 transitions, 0 diverged), property-tests 27/29 passed (2 expected failures: `PBT-H3`, `PBT-H4`; `PBT-17` now passes 200/200), `repro-bugs` 1/20 (`CE-7` doc behavior only), `repro-history` 2/13 (`HIST-2`, `HIST-6`).

### Updates at `c3bacb887` (`jods@5.0.3`, Release PR #571)

- **History bundle slimming & `clear()` entries notification (PR #565 `62df8b388`, PR #573 `92ff425ff`):** replaced internal `createStore({ n: 0 })` + `computed()` nav tracking in `src/history/core.ts` with a lightweight `Pulse` cell in new `src/history/pulse.ts` (lines `1-68`; keys `0: canUndo`, `1: canRedo`, `2: currentIndex`, `3: entry count`) and dual `live`/`rec` store subscribers (`core.ts:151-186`). `clear()` (`core.ts:571-591`) now increments `this.count++` (line `584`) before `this.bump()` so `entries`-only readers hear of `clear()`. `travelTo()` restore loop shifted to `core.ts:463-492` (`HIST-2` and `HIST-6` remain open). `PBT-H10` strengthened to directly assert `entries`-only `computed()` + subscriber notification across `write`/`undo`/`redo`/`clear`.
- **LIS DOM list moves & empty templates (PR #570 `3133c25bc`):** extracted shared LIS-based row arrangement (`src/html/arrange.ts`, 48 lines) used by both `src/html/index.ts` and `src/list/index.ts` (now 66 lines), keeping the focused row fixed while minimizing DOM moves, plus empty-template anchoring (`src/html/index.ts:176`). Outside `formal/tla/` reactive-core scope; noted as unmodeled.
- **Verification:** TLC 168 checks (116 pass, 52 fail), trace validation 37/37 admitted (162 transitions, 0 diverged), property-tests 27/29 passed (2 expected failures: `PBT-H3`, `PBT-H4`; strengthened `PBT-H10` passes 200/200), `repro-bugs` 1/20 (`CE-7` doc behavior only), `repro-history` 2/13 (`HIST-2`, `HIST-6`).

### Updates at `6259ec670` (`jods@5.0.4`, Release PR #577)

- **Fast batched/repeated writes (PR #572 `98688b7b7`):** `src/core/store/engine.ts` (now 730 lines, +10 net lines) adds a per-watcher `Log.x` `Map` cache in `noted()` (`298-307`, reset at `refresh()` `226-229`) and broadens `from.ks` caching in `tell()` (`313-319`, cleared in `on()`/`off()`/`deleteProperty`). No reactive-core semantics changed; all shifted `src/core/store/engine.ts` line references updated.
- **Unified `jods/html` + `jods/html/hydrate` runtime (PR #563 `ee45c0eac`):** splits client-only helpers into `src/html/client-api.ts` (83 lines) and `src/html/client-keys.ts` (88 lines) while sharing `src/html/runtime.ts` (618 lines) across `src/html/index.ts` (19 lines) and `src/html/hydrate.ts` (346 lines); `src/html/arrange.ts` (48 lines) unchanged. Outside `formal/tla/` reactive-core scope (unmodeled).
- **Verification:** TLC 168 checks (116 pass, 52 fail), trace validation 37/37 admitted (162 transitions, 0 diverged), property-tests 27/29 passed (2 expected failures: `PBT-H3`, `PBT-H4`), `repro-bugs` 1/20 (`CE-7` doc behavior only), `repro-history` 2/13 (`HIST-2`, `HIST-6`).

### Updates at `fea769bcf` (`jods@5.1.0`, Release PR #584)

- **Subscriber-churn and store-in-store fixes (PR #589 `9936b2923`):** `src/core/store/engine.ts` (now 750 lines) updates `again()` (`132-142`), `unseen()` (`147-157`), `drop()` (`175-181`), and `wake()` (`271`) to prevent dropped-slot staleness, unbounded throwing-watcher logs, and inner-store `s.up` leaks; `src/history/core.ts` (now 612 lines) uses `declare private` fields and moves `hideInternals()` to constructor end (`188`). Zero reactive-core regressions found; all shifted line references updated.
- **Optional `jods/context` (PR #585 `aeffb6261`):** adds standalone W3C `context-request` `provide()`/`consume()` in `src/context/index.ts` (82 lines). Outside `formal/tla/` reactive-core scope (unmodeled).
- **Shadow-crossing `ancestor()` (PR #586 `f16772d1b`):** adds `src/element/ancestor.ts` (18 lines), re-exported from `src/element/index.ts:4` (now 517 lines). Outside `formal/tla/` reactive-core scope (unmodeled); shifted `src/element/index.ts` line references updated.
- **Standalone fast `jods/html` runtime restored (PR #582 `dfa0c5199`):** reverts PR #563 (removes `client-api.ts` and `client-keys.ts`), restoring standalone client rendering in `src/html/index.ts` (355 lines) while `src/html/hydrate.ts` (344 lines) uses `src/html/runtime.ts` (623 lines); `src/html/arrange.ts` (48 lines) unchanged. Outside `formal/tla/` reactive-core scope (unmodeled).
- **Verification:** TLC 168 checks (116 pass, 52 fail), trace validation 37/37 admitted (162 transitions, 0 diverged), property-tests 27/29 passed (2 expected failures: `PBT-H3`, `PBT-H4`), `repro-bugs` 1/20 (`CE-7` doc behavior only), `repro-history` 2/13 (`HIST-2`, `HIST-6`).

### Changes in `jods@5.2.0` (`c479ad6ff`, Release PR #597 on 2026-12-27)

- **`persist/local` + `sync` coordination (PR #595 `0baad6b81`, fix #430):** adds `declare y?: number` active `sync()` refcount on `Node` at `src/core/store/engine.ts:483` (file now 751 lines, shifting `engine.ts` lines `>= 483` by `+1`; all live line references above refreshed). `src/sync/core.ts` (497 lines) maintains the refcount with idempotent cleanup, and `src/persist/local.ts` (239 lines) skips cross-tab `storage`/`pageshow` takes while synced. Zero reactive-core regressions; protocol-level behavior verified by `formal/protocols/checkers/replay-persist-sync.mjs` (3/3 scenarios) and `random-tabs.mjs --self-test` (3600/3600).
- **Optional `jods/diff` entry (PR #593 `8f90fb3c5`):** exposes `diff` and `DiffResult` from `jods/diff` (`src/diff/index.ts`, 14 lines) while keeping `diff` on `jods`. Outside `formal/tla/` scope (unmodeled; `CORE-077` updated).
- **Unified `jods/html/hydrate` SSR-walk adapter (PR #596 `a58f1946f`):** unifies `jods/html/hydrate` onto the 5.0 runtime (`src/html/index.ts` 8 lines, `src/html/hydrate.ts` 159 lines, `src/html/runtime.ts` 365 lines). Outside `formal/tla/` reactive-core scope (unmodeled).
- **5.x dev-mode 6.0 `onUpdate` migration hint (PR #599 `070cfcb85`):** adds dev-only warning wrapper in `src/index.dev.ts` (150 lines) and `src/migration-hint.dev.ts` (336 lines) for callbacks relying on whole-store triggers that will become fine-grained in `jods` 6.0. Zero production reactive-core change; outside `formal/tla/` scope (unmodeled).

### Changes in `jods@5.2.1` (`4edf0dba2`, Release PR #618 on 2026-12-28)

- **Child lifecycle read isolation (PR #614 `44ac0978e`, fix #603):** wraps child lifecycle hooks in `watch(0, () => ...)` at `src/element/index.ts:329` (`ondisconnect`), `377` (`build`), and `405, 411` (`onconnect`) so store reads inside child hooks never subscribe an enclosing parent `_paint()` watcher (0 line shifts, file remains 517 lines; outside `ElementBinding.tla`'s single-element abstraction; verified by `src/__tests__/element/child-hook-track.test.ts` 8/8 and `src/__tests__/element/element.test.ts` 101/101). Also moves `fieldsOf` descriptor lookup inside `checkForms()` in dev-only `src/element/hints.ts` (129 lines, unmodeled).
- **CI copy hygiene, docs parity, and MCP export checks (PR #615 `8b889a00f`):** adds `jods/html/hydrate` coding-agent page entry in `AGENTS.d.ts` plus em-dash comment/string cleanups in `src/stream/{core,source,types,utils}.ts` and `src/frameworks/react/debugger/{debugger.ts,debugger.tsx,index.ts}` (0 line shifts, 0 reactive-core changes, outside `formal/tla/` scope).
- **Chromium dist verification suite (PR #616 `85e52f3d8`):** adds browser dist tests and `verify-jods` skill (no `src/` changes; outside `formal/tla/` scope).

### Changes in `jods@6.0.0` (`e434023bb`, tag `v6.0.0`, Release PR #634 + PR #645 on 2026-12-28)
- **`src/core/store/engine.ts` (751 -> 653 lines, PR #598):** `onUpdate()` and `subscribe()` now track only exact read paths; `Slot` and `deep` were removed. All 7 non-history TLA+ specs (`StoreCore`, `ComputedCore`, `ComputedEdgeCases`, `DynamicDeps`, `MultiStoreBatch`, `NestedAndNotify`, `ElementBinding`) still match 6.0.0 semantically; all line references and all 20 spec SHA-256 hashes are refreshed.
- **`src/history/core.ts` (571 -> 203 lines, PR #639):** Rewritten to change-based `Step[]` undo with turn-based microtask coalescing (`queueMicrotask(end)`), `flush()`, `length`, `currentIndex`, `travelTo()`, `stays()`, and `join(last)` `throttleMs`; removed `getEntries()`, `getCurrentIndex()`, `back()`, `forward()`, `pulse.ts`, and `snapshot.ts`. **`HistoryCore.tla` is not re-modeled for 6.0.**
- **`src/element/index.ts` (489 -> 439 lines, PR #626) & `src/element/ancestor.ts` (PR #623):** Compacted prop getters/setters into `names()` and updated `ancestor()` to walk `assignedSlot`. `ElementBinding.tla` line refs refreshed.
- **Checkers on `e434023bb`:** `run-all.mjs` 168 checks (116 pass, 52 expected CE); `trace-validator.mjs` 30/37 admitted (all 23 StoreCore/ComputedCore/MultiStoreBatch traces admitted; 7/14 HistoryCore traces diverge against 5.x `HistoryCore.tla`); `property-tests.mjs` 27/29 pass (expected `PBT-H3`/`PBT-H4`, ported off `getEntries()` and root `diff`); `repro-bugs.mjs` 1/20 (`CE-7`); `repro-history.mjs` 3/13 (`HIST-2`/`HIST-6` intentional via `stays()`, plus `HIST-3` regression on redo across `delete s.computed`).
