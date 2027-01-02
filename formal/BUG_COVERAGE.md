# Jods Past Bugs & Formal Verification Coverage

> **Status at `jods@7.0.0` (`main` @ `795fe5753`):** The four core JavaScript checkers (`trace-validator.mjs`, `property-tests.mjs`, `repro-bugs.mjs`, `repro-history.mjs`) were ported to the 7.0 API during 7.0 development (`c870fd0d6`, `e35243bc6`) and re-verified at `795fe5753`. Retirements: `CE-10`/`PBT-7` (`aada4959f`), `M2`/`M3` (`ea7d2abdf`), and `jods/persist`/`jods/sync` (`c056e2522`; replaced by `jods/live`). Live source line refs are pinned to `795fe5753`; historical bug entries keep their original pins.

- **Repository:** `clamstew/jods`
- **Pinned Commit:** `795fe5753f573a3cdbe03db1802c6c3251fc431d` (`795fe5753`, `jods@7.0.0`, tag `v7.0.0`, Release PR #771, Jods 7.0 PR #770; previous pin `de73658a3`, `jods@6.3.0`; `jods@6.3.1` `87869954c` was never pinned on `main`)
- **Source line numbers:** historical entries labelled `e857da1` cite `e857da1` lines. Live findings (`FV-500-1`, `FV-500-PEEK`, `ISSUE-649`/`HIST-*`, `CE-6`, `ElementBinding`) cite `795fe5753` (`jods@7.0.0`) paths in `src/core/store/engine.ts`, `src/batch/index.ts`, `src/history/core.ts`, `src/element/index.ts`, and `src/element/ancestor.ts`.
- **Total tracked bugs & findings:** 38
  - **Covered by TLA+ models:** 22
  - **Partly covered:** 5
  - **Uncovered (modelable runtime bugs):** 2
  - **Outside formal modeling (packaging, types, build, docs, dev warnings):** 9


## Update at `795fe5753` (`jods@7.0.0`, tag `v7.0.0`, PR #770)

- **Release:** `jods@7.0.0` (`795fe5753f573a3cdbe03db1802c6c3251fc431d`, tag `v7.0.0`, Release PR #771, Jods 7.0 PR #770 `77c56107a`). Previous release `jods@6.3.1` (`87869954c`) was never pinned on `main` (PR #769 closed); last release pin merged on `main` was `jods@6.3.0` (`de73658a3`, PR #756).
- **Bug status:** No new regressions. `CE-6`, `FV-500-PEEK`, `FV-500-1`, and `ISSUE-649`/`HIST-3` remain FIXED. `CE-10` (`ISSUE-84-SKIP`) is retired in 7.0 (`aada4959f`, public `skipInitialCall` removed); `jods/persist` and `jods/sync` were removed in 7.0 (`c056e2522`) and replaced by `jods/live` (`formal/live/`).
- **Checkers at `795fe5753` (TLC 1.7.4):** `run-all.mjs` 174 checks (126 pass, 48 expected CE); `trace-validator.mjs` 35/35 active admitted (152 transitions, 0 diverged, M2/M3 retired); `property-tests.mjs` 25/27 active pass (H3/H4 expected, PBT-7 retired); `repro-bugs.mjs` 1/19 active (`CE-7`, CE-10 retired); `repro-history.mjs` 2/14 (`HIST-2`/`HIST-6`); `protocols/checkers/all.mjs --self-test` 3/3 active suites pass (4 6.x sync suites skipped, persist retired); `live/run.mjs` 12/12 pass.
## Update at `de73658a3` (`jods@6.3.0`, tag `v6.3.0`, Release PR #754)

- **Audit range `f2ed94d8c..de73658a3` (`6.3.0`):** No tracked bug status changes. PR #739 (`5a4381c14`) adds `onSave` after successful writes and a 200 ms second look after bfcache `pageshow` across `src/persist/` (`core.ts` 230 -> 245, `indexeddb.ts` 247 -> 267, `local.ts` 248 -> 257, `session.ts` 107 -> 139, `storage.ts` 309 -> 326, `types.ts` 84 -> 91, `web-storage.ts` 65 -> 70). None of the `formal/protocols/` persist models or replay harnesses model `onSave` or `pageshow`/bfcache, and no tracked bug in `BUG_COVERAGE.json` touches `src/persist/`. Zero changes in `src/core`, `src/history`, `src/batch`, `src/computed`, `src/element`, `src/json`, `src/sync`, or `src/list`.
- **Checkers at `de73658a3`:** `run-all.mjs` 174 checks (126 pass, 48 expected CE); `trace-validator.mjs` 37/37 admitted (162 transitions, 0 diverged); `property-tests.mjs` 27/29 pass (expected `PBT-H3`/`PBT-H4`, 200 runs each); `repro-bugs.mjs` 1/20 (`CE-7`); `repro-history.mjs` 2/14 (`HIST-2`/`HIST-6`); `protocols/checkers/all.mjs --self-test` 11/11 suites (80/80 TLC checks, 6/6 `tlc-parser.test.mjs`).

## Update at `f2ed94d8c` (`jods@6.2.7`, tag `v6.2.7`, Release PR #722)

- **Audit range `8c4d83ea..f2ed94d8c` (`6.2.2`-`6.2.7`):** No tracked bug status changes. PR #709 (`7e4e18161`) updates `src/core/store/engine.ts:248` (stays 656 lines) and `src/json/index.ts` (127 -> 134 lines) for `json()` copy invalidation when a copy is placed into a store and mutated. PR #711 (`d90710d47`) updates `engine.ts:416,557` (stays 656 lines) so `pop()`, `shift()`, and `splice()` return live wrapped rows. PR #702 (`47af40201`) adds `window &&` guards in `src/persist/local.ts` (247 -> 248 lines) and `src/persist/session.ts` (108 -> 107 lines) for Node 25 SSR safety. PRs #699, #708, #713, #715, #717 update `src/html/hydrate.ts` (162 lines) and `src/html/runtime.ts` (381 lines), outside `formal/tla/` and `formal/protocols/` scope. Zero changes in `src/history`, `src/batch`, `src/computed`, `src/element`, `src/sync`, or `src/list`.
- **Checkers at `f2ed94d8c`:** `run-all.mjs` 174 checks (126 pass, 48 expected CE); `trace-validator.mjs` 37/37 admitted (162 transitions, 0 diverged); `property-tests.mjs` 27/29 pass (expected `PBT-H3`/`PBT-H4`, 200 runs each); `repro-bugs.mjs` 1/20 (`CE-7`); `repro-history.mjs` 2/14 (`HIST-2`/`HIST-6`); `protocols/checkers/all.mjs --self-test` 11/11 suites (80/80 TLC checks, 6/6 `tlc-parser.test.mjs`).

## Update at `8c4d83ea` (`jods@6.2.1`, tag `v6.2.1`, Release PR #670)

- **PR #682 (`a7c7c0c89`, Symbol keys kept out of reactive tracking):** Adds `Log.sy` at `src/core/store/engine.ts:9, 420-421, 512, 514` and `src/element/index.ts:372`, and skips `this.k++` on Symbol add/delete at `engine.ts:436, 445` (`engine.ts` 655 -> 656 lines, shifting lines `>= 421` by `+1`, including `c.h = {}` at `engine.ts:625`). Well-known `Symbol.*` reads still fall back to whole-store tracking. All TLA+ models abstract keys over a finite string-key set, so no model rule changes.
- **PR #665 (`f14e6bb02`, persist/sync aliased list-item fix):** Adds `src/diff/apart.ts` (78 lines) and updates `src/persist/local.ts` (243 -> 247 lines), `src/sync/patch.ts` (194 -> 211 lines), and `src/sync/computed.ts` (128 -> 127 lines) to separate an object referenced in both a list and another property before conflicting ids are written during merge/patch. Does not close any existing tracked bug in `BUG_COVERAGE`; all 11/11 `formal/protocols/` suites pass.
- **PR #667 (`4301b3e1b`) & PR #674 (`4cca0e335`, dev-only own-field warning):** Adds dev-only `beginOwnPaint`/`endOwnPaint` hooks in `src/element/index.ts:368, 394` (438 -> 441 lines) and `src/element/hints.ts` (158 -> 252 lines). Stripped in production; outside `ElementBinding.tla` scope.
- **Checkers at `8c4d83ea`:** `run-all.mjs` 174 checks (126 pass, 48 expected CE); `trace-validator.mjs` 37/37 admitted (162 transitions, 0 diverged); `property-tests.mjs` 27/29 pass (expected `PBT-H3`/`PBT-H4`, 200 runs each); `repro-bugs.mjs` 1/20 (`CE-7`); `repro-history.mjs` 2/14 (`HIST-2`/`HIST-6`); `protocols/checkers/all.mjs --self-test` 11/11 suites (80/80 TLC checks, 6/6 `tlc-parser.test.mjs`).

## Historical update at `39b5097f` (`jods@6.2.0`, Release PR #661)

- **`persist-8` ([PR #662](https://github.com/clamstew/jods/pull/662), `53bb062bb`, fix for [#317](https://github.com/clamstew/jods/issues/317)):** **FIXED in `jods@6.2.0`** (promoted from unreleased). `jods/persist`, `jods/persist/local`, and `jods/persist/indexeddb` keep the first unusable-data backup in `<key>.backup` and the latest different one in `<key>.backup2`, and `clearPersisted()` clears both (`src/persist/storage.ts:196-212,223-238` [309 lines], `src/persist/core.ts:188` [230 lines], `src/persist/local.ts:19-20,192-193` [243 lines], `src/persist/indexeddb.ts:167-169` [247 lines]). `formal/protocols/checkers/repro.mjs` expects `persist-8` to report `NOT REPRODUCED` on `39b5097f` (it still reproduces on `jods@6.1.0`). `PersistVersions.tla` tracks only the first backup (`.backup2` is not re-modeled), so row `V2` remains a documented limit.
- **PR #654 (`ba34e9a5e`) & PR #664 (`a4cb13c77`):** `useJods` nested-read parity, fine-grained Preact, and `getState()` TypeScript types in `src/frameworks/`; outside `formal/tla/` scope. Zero changes in `src/core`, `src/computed`, `src/batch`, `src/history`, `src/element`, `src/sync`, or `src/list`.
- **Checkers at `39b5097f`:** `run-all.mjs` 174 checks (126 pass, 48 expected CE); `trace-validator.mjs` 37/37 admitted (162 transitions, 0 diverged); `property-tests.mjs` 27/29 pass (expected `PBT-H3`/`PBT-H4`, 200 runs each); `repro-bugs.mjs` 1/20 (`CE-7`); `repro-history.mjs` 2/14 (`HIST-2`/`HIST-6`); `protocols/checkers/all.mjs --self-test` 11/11 suites (80/80 TLC checks, 6/6 `tlc-parser.test.mjs`).

## Historical status on main @ 68e2f9654267c00dbcddc97452e80fd45624be87 (`jods@6.1.0`, tag `v6.1.0`, Release PR #646)

- **Core bug reproductions (`repro-bugs.mjs`):** **1/20 reproduce** (unchanged from `e434023bb`): only `CE-7` (documented behavior). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain FIXED.
- **History reproductions (`repro-history.mjs`):** **2/14 reproduce** (including controls HIST-C1 and HIST-C2 in the 14; down from 3/14 at `e434023bb`):
  - **FIXED in 6.1.0 (`HIST-3`, [issue #649](https://github.com/clamstew/jods/issues/649), [PR #650](https://github.com/clamstew/jods/pull/650) `7ffe91858`):** `HIST-3` is now `NOT_REPRO`. Each `Step` records `had[2] = Object.keys(was)` once in `note()` (`src/history/core.ts:101`), `go()` (`158`) guards `stays()` with `back || k in was || !had[2]?.includes(k)`, and `differ()` (`20`) adds `!(k in a) && step?.get(b)?.[2]?.includes(k)`. Deleted computed values stay deleted on `redo()` and forward `travelTo()`, and `travelTo()` lands on the exact target index.
  - **Inverse control (`HIST-3b`):** `NOT_REPRO` on 6.1.0 (`68e2f9654`). A computed or method added after `undo()` survives `redo()` and forward `travelTo()`.
  - `HIST-2` and `HIST-6` still reproduce and remain **intentional by design** (`stays()` at `src/history/core.ts:13-14,158`).
- **PR #644 (`108a4444e`, `ancestor()` throws by default):** `src/element/ancestor.ts` (18 -> 47 lines) now throws when no ancestor matches unless `{ optional: true }` is passed (returning `null`). Outside `ElementBinding.tla` reactive-core scope; documented as unmodelled.
- **PR #607 (`3e674ba01`, `Symbol.dispose` + fine-grained `useJods`) & PR #609 (`aa2be84c6`, React 18 `useSyncExternalStore`):** `api.subscribe()` attaches `off[Symbol.dispose] = off` at `src/core/store/engine.ts:531-534` (652 -> 655 lines); teardown semantics (`stop(w)`) are unchanged and lines after 530 shifted by +3. React adapter changes in `src/frameworks/react/useJods.ts` and `src/utils/reactUtils.ts` are outside `formal/tla/` scope.
- **Trace validation (`trace-validator.mjs`):** **37/37 traces admitted** (162 total JS transitions), **0 diverged** (all 14 `HistoryCore` traces validate against default mode `v610`, including `H8` landing on index 2 with `dbl` staying deleted).
- **Property-based tests (`property-tests.mjs`):** **27/29 pass**, 2 expected fails (`PBT-H3`, `PBT-H4`; 200 runs each).
- **TLC (`run-all.mjs`):** **174 checks (126 pass, 48 expected counterexamples)** across all 8 specs (`HistoryCore.tla` default mode `v610` passes 7/7 in base, `throttle100`, and `inactive`; historical `v600` and `pr650a` retain their expected counterexamples).
- **Protocol models (`formal/protocols/`):** `formal/protocols/checkers/all.mjs --self-test` passes **11/11** suites (**80/80** TLC checks, 6/6 `tlc-parser.test.mjs` tests).

## Status on main @ e434023bb4f601ccce682eec960a360a1d42bee9 (`jods@6.0.0`, tag `v6.0.0`, Release PR #634 + PR #645)

- **Core bug reproductions (`repro-bugs.mjs`):** **1/20 reproduce** (unchanged from `4edf0dba2`): only `CE-7` (documented behavior). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain FIXED.
- **History reproductions (`repro-history.mjs`):** **3/14 reproduce** (+2 controls, up from 2/13 at `4edf0dba2`):
  - `HIST-2` and `HIST-6` still reproduce, and are now **intentional by design** in 6.0 (`stays()` at `src/history/core.ts:13,151` leaves newly added computed values on the store during `undo()`).
  - **NEW 6.0 REGRESSION (`HIST-3`, [issue #649](https://github.com/clamstew/jods/issues/649)):** Redo or forward `travelTo()` across `delete s.computed` resurrects the deleted computed value because `stays(undefined, computedFn)` at `src/history/core.ts:13,151` returns `true` and copies the computed back into `was` instead of deleting it (and `shows()`/`differ()` at `src/history/core.ts:20,31,142` treats the step as invisible, causing `travelTo()` to overshoot). Captured by TLC counterexample in `HistoryCore[v600].DeletedComputedNotResurrected`. Status: `open`; introduced by PR #639 in jods@6.0.0 (`e434023bb`); fix [PR #650](https://github.com/clamstew/jods/pull/650) is in progress and not merged.
  - **Inverse control (`HIST-3b`):** A computed or method added after `undo()` must survive `redo()` and forward `travelTo()`. `NOT_REPRO` on 6.0.0 (`e434023bb`); `REPRODUCED` on PR #650 first attempt (`715b4427`, matching `HistoryCore[pr650a].AddedFunctionSurvivesTravel`).
- **Trace validation (`trace-validator.mjs`):** **37/37 traces admitted** (162 total JS transitions), **0 diverged** (all 14 `HistoryCore` traces validate against the re-modeled 6.0 `HistoryCore.tla` in `v600` mode).
- **Property-based tests (`property-tests.mjs`):** **27/29 pass**, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each; ported off removed `getEntries()`/`getCurrentIndex()` and root `diff`).
- **TLC (`run-all.mjs`):** **174 checks (126 pass, 48 expected counterexamples)** across all 8 specs (`HistoryCore.tla` re-modeled for 6.0 with `v600`, `pr650a`, and `perStepDeleted` modes).

## Status on main @ 4edf0dba25ff62d186fb265ae7b0d84a2a5c83ef (`jods@5.2.1`, Release PR #618)

- **Core bug reproductions (`repro-bugs.mjs`):** **1/20 reproduce** (unchanged from `c479ad6ff`): only `CE-7` (documented behavior, not a bug). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain **FIXED**.
- **History reproductions (`repro-history.mjs`):** **2/13 reproduce** (+2 controls, unchanged from `c479ad6ff`): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:464-493`).
- **PR #614 (`44ac0978e`, fix #603):** wraps child `ondisconnect` (`329`), `build` (`377`), and `onconnect` (`405`, `411`) in `watch(0, () => ...)` in `src/element/index.ts` (0 line shifts, 517 lines; outside `ElementBinding.tla` single-element abstraction) and moves `fieldsOf` lookup inside `checkForms()` in dev-only `src/element/hints.ts` (129 lines).
- **PR #615 (`8b889a00f`) & PR #616 (`85e52f3d8`):** CI copy hygiene, docs parity, MCP export checks, `jods/html/hydrate` coding-agent entry, comment em-dash cleanups in `src/stream/*` and `src/frameworks/react/debugger/*`, and Chromium dist verification suite. Zero reactive-core changes.
- **Trace validation (`trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged.
- **Property tests (`property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each).
- **TLC (`run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `c479ad6ff`).
## Status on main @ c479ad6ffef546f0b93a2aa9921abb819c2daffd (`jods@5.2.0`, Release PR #597)

- **Core bug reproductions (`repro-bugs.mjs`):** **1/20 reproduce** (unchanged from `fea769bcf`): only `CE-7` (documented behavior, not a bug). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain **FIXED**.
- **History reproductions (`repro-history.mjs`):** **2/13 reproduce** (+2 controls, unchanged from `fea769bcf`): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:464-493`).
- **PR #595 (`0baad6b81`, fix #430 `persist/local` + `sync`):** adds `declare y?: number` at `src/core/store/engine.ts:483` (shifting lines `>= 483` by `+1`, e.g. `FV-500-PEEK` `c.h = {}` now `engine.ts:720`), refcounts `node.y` with idempotent cleanup in `src/sync/core.ts`, and skips cross-tab `storage`/`pageshow` takes while synced in `src/persist/local.ts`. Verified via vitest, `formal/protocols/checkers/replay-persist-sync.mjs` (3/3 scenarios), and `random-tabs.mjs --self-test` (3600/3600); zero reactive-core regressions.
- **PR #593 (`8f90fb3c5`, optional `jods/diff`), PR #596 (`a58f1946f`, unified `jods/html/hydrate`), and PR #599 (`070cfcb85`, dev-mode 6.0 `onUpdate` migration hint):** outside `formal/tla/` reactive-core scope (unmodeled); verified via vitest (97/97 across the 5 new/changed suites) and `dist/` checks with zero regressions.
- **Trace validation (`trace-validator.mjs`):** 37/37 traces admitted (162 total JS transitions), 0 diverged.
- **Property-based tests (`property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each).
- **TLC (`run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `fea769bcf`).
## Status on main @ fea769bcf1a9d3afcbbf9af0d37662d576272f47 (`jods@5.1.0`, Release PR #584)

- **Core bug reproductions (`repro-bugs.mjs`):** **1/20 reproduce** (unchanged from `6259ec670`): only `CE-7` (documented behavior, not a bug). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain **FIXED**.
- **History reproductions (`repro-history.mjs`):** **2/13 reproduce** (+2 controls, unchanged from `6259ec670`): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:464-493`).
- **PR #589 (`9936b2923`, subscriber-churn and store-in-store fixes in `src/core/store/engine.ts` and `src/history/core.ts`):** audited `again()` (`132-142`), `unseen()` (`147-157`), `drop()` (`175-181`), and `wake()` (`271`) in `src/core/store/engine.ts` (750 lines), plus `declare private` field slimming and `hideInternals()` placement (`188`) in `src/history/core.ts` (612 lines). No regressions or invariant violations found; refreshed all shifted line refs across `formal/`.
- **PR #585 (`aeffb6261`, optional `jods/context`):** adds W3C `context-request` `provide()` and `consume()` in `src/context/index.ts` (82 lines). Outside `formal/tla/` reactive-core scope (unmodeled).
- **PR #586 (`f16772d1b`, Shadow-crossing `ancestor()`):** adds `src/element/ancestor.ts` (18 lines), re-exported from `src/element/index.ts:4` (517 lines). Outside `formal/tla/` reactive-core scope (unmodeled); shifted `src/element/index.ts` line refs refreshed.
- **PR #582 (`dfa0c5199`, fast standalone `jods/html` runtime restored):** reverts PR #563 (removes `client-api.ts` and `client-keys.ts`), restoring `src/html/index.ts` (355 lines) while `src/html/hydrate.ts` (344 lines) uses `src/html/runtime.ts` (623 lines); `src/html/arrange.ts` (48 lines) unchanged. Outside `formal/tla/` reactive-core scope (unmodeled).
- **TLC (`run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `6259ec670`).
- **Trace validation (`trace-validator.mjs`):** 37/37 traces admitted (162 JS transitions), 0 diverged.
- **Property-based tests (`property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each).

## Status on main @ 6259ec670880b9b8c449bc683c1162a54406eea5 (`jods@5.0.4`, Release PR #577)

- **Core bug reproductions (`repro-bugs.mjs`):** **1/20 reproduce** (unchanged from `c3bacb887`): only `CE-7` (documented behavior, not a bug). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain **FIXED**.
- **History reproductions (`repro-history.mjs`):** **2/13 reproduce** (+2 controls, unchanged from `c3bacb887`): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop at `src/history/core.ts:463-492`).
- **PR #572 (`98688b7b7`, fast repeated writes in `src/core/store/engine.ts`):** audited `noted()` `Log.x` `Map` cache (`298-307`, reset in `refresh()` `226-229`) and `tell()` `from.ks` cache (`313-319`). No regressions or invariant violations found; refreshed shifted `src/core/store/engine.ts` line refs across `formal/`.
- **PR #563 (`ee45c0eac`, unified `jods/html` and `jods/html/hydrate` runtime):** shared `src/html/runtime.ts` (618 lines), `src/html/hydrate.ts` (346 lines), `src/html/index.ts` (19 lines), plus new `src/html/client-api.ts` (83 lines) and `src/html/client-keys.ts` (88 lines); `src/html/arrange.ts` (48 lines) unchanged. Outside `formal/tla/` reactive-core scope.
- **TLC (`run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `c3bacb887`).
- **Trace validation (`trace-validator.mjs`):** 37/37 traces admitted (162 JS transitions), 0 diverged.
- **Property-based tests (`property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each).

## Status on main @ c3bacb887c5485382e80e9b8fe55988270ef109b (`jods@5.0.3`)

- **Core bug reproductions (`repro-bugs.mjs`):** **1/20 reproduce** (unchanged from `8482c1d9d`): only `CE-7` (documented behavior, not a bug). `CE-6`, `FV-500-PEEK`, and `FV-500-1` remain **FIXED**.
- **History reproductions (`repro-history.mjs`):** **2/13 reproduce** (+2 controls, unchanged from `8482c1d9d`): `HIST-2` and `HIST-6` remain open (`travelTo()` restore loop now at `src/history/core.ts:463-492`); `HIST-3`, `HIST-4`, `HIST-5`, `HIST-7`, and `HIST-9` remain **FIXED**.
- **TLC (`run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples; identical matrix to `8482c1d9d`).
- **Trace validation (`trace-validator.mjs`):** 37/37 traces admitted (162 JS transitions), 0 diverged.
- **Property-based tests (`property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each). `PBT-H10` strengthened to also verify `entries`-only `computed()` + subscriber notification on `clear()` (PR #573).
- **5.0.3 changes audited:**
  - **PR #565 (`62df8b388`, `jods/history` slimming):** replaced internal `createStore({ n: 0 })` + `computed()` nav tracking in `src/history/core.ts` with a lightweight `Pulse` cell in new `src/history/pulse.ts` (lines `1-68`; keys `0: canUndo`, `1: canRedo`, `2: currentIndex`, `3: entry count`) and dual `live`/`rec` store subscribers (`core.ts:151-186`). No semantic regressions; line refs refreshed in `HistoryCore.tla`, `COVERAGE.md`, and `coverage.json`.
  - **PR #573 (`92ff425ff`, `history.clear()` entries notification):** `clear()` (`src/history/core.ts:571-591`) now increments `this.count++` (line `584`) before `this.bump()` so `entries`-only reactive readers hear of `clear()`; directly verified by `PBT-H10` (200/200).
  - **PR #570 (`3133c25bc`, `src/html/arrange.ts` LIS list moves):** extracted shared LIS-based DOM row arrangement (`src/html/arrange.ts`, 48 lines) used by both `src/html/index.ts` and `src/list/index.ts` (66 lines), keeping the focused row fixed while minimizing DOM moves, plus empty-template anchoring (`src/html/index.ts:176`). Outside `formal/tla/` reactive-core scope; noted as unmodeled in `COVERAGE.md` / `coverage.json`.

## Status on main @ 8482c1d9d51a5951c9b2a6121a738b428705261f (`jods@5.0.2`)

- **Core bug reproductions (`repro-bugs.mjs`):** **1/20 reproduce** (down from 2/20 at `7c170c466`): only `CE-7` (documented behavior, not a bug).
  - **FIXED in `5.0.2` (PR #559 `90da6a290`):** `FV-500-1` (`src/batch/index.ts:31-48`, specifically lines `39-40`: `if (failed) while (batches.length > at) close();` unwinds every batch frame opened above `at`, including `beginBatch(B)` on another store; `MultiStoreBatch[main].NoLeakedCrossStoreBatch` now **PASSES** in 375/156 states; `PBT-17` passes 200/200; trace `M5` admitted). Model boundary: assumes subscriber callbacks run by `close()` during unwind do not themselves throw.
  - `CE-6` and `FV-500-PEEK` remain **FIXED** (since `5.0.0`).
- **History reproductions (`repro-history.mjs`):** **2/13 reproduce** (+2 controls, unchanged from `7c170c466`): `HIST-2` and `HIST-6` remain open; `HIST-3`, `HIST-4`, `HIST-5`, `HIST-7`, and `HIST-9` remain **FIXED**.
- **TLC (`run-all.mjs`):** 168 checks (116 pass, 52 expected counterexamples). `MultiStoreBatch[main]` now passes all 4 invariants including `NoLeakedCrossStoreBatch`; historical mode `MultiStoreBatch[main_7c170c46]` preserves the `jods@5.0.1` `FV-500-1` counterexample (FAIL in 149/87 states).
- **Trace validation (`trace-validator.mjs`):** 37/37 traces admitted (162 JS transitions), 0 diverged (trace `M5` updated to validate the `5.0.2` cross-store unwind on throw).
- **Property-based tests (`property-tests.mjs`):** 27/29 pass, 2 fail (`PBT-H3`, `PBT-H4`; 200 runs each). `PBT-17` (`FV-500-1`) now passes 200/200.
- **Other `5.0.2` changes audited:** PR #558 `16905255c` (small fixes in `src/core/store/engine.ts:518` setter-only descriptor check, `src/diff/walk.ts:25,30,85` NaN equality and `Object.hasOwn`, `src/json/index.ts:36,55,75,107` null/proxy fast-path guard, `src/life-cycle/on-update.tsx:12` console.error) and PR #564 `4f47328c1` (`src/persist/local.ts` `put()` helper and deferred `clash` calculation; `random-tabs.mjs --self-test` passes 3600/3600 programs).

## Status on main @ 7c170c466472da1be4d6cf8150eff4f88c756f2a (`jods@5.0.1`)

- **Core bug reproductions (`repro-bugs.mjs`):** **2/20 reproduce**: `CE-7` (documented behavior, not a bug) and **`FV-500-1`** (new open bug in `5.0.0`: throwing `batch(A, fn)` after `beginBatch(B)` leaks `B` on `G.batches`, `src/batch/index.ts:31-46`). Two bugs are now **FIXED** in `5.0.0`:
  - `CE-6` (`ISSUE-105-BATCH-OVERNOTIFY`): **FIXED** in PR #530 (`deliver(s)` at `src/core/store/engine.ts:342-351` skips notify when `G.dirty.get(s)` is empty; `StoreCore[main].NoSpuriousEmptyBatchNotify` passes; `PBT-3` passes 200/200; trace `S5` admitted).
  - `FV-500-PEEK`: reported during the PR #530 audit (`9dbcbddb7`) and **FIXED** before #530 merged (`peek()` returns `n.h || e` at `src/core/store/engine.ts:181-187, 699`; `PBT-16` passes 200/200).
- **History reproductions (`repro-history.mjs`):** **2/13 reproduce** (+2 controls, down from 6/13 at `9ebb87513`):
  - **FIXED in `5.0.0`** (per-entry `this.places` WeakMap in `src/history/core.ts:97, 243-246` replacing `computed-registry.ts`): `HIST-3`, `HIST-4`, `HIST-5`, `HIST-7`, and `HIST-9`.
  - **STILL OPEN in `5.0.0`:** `HIST-2` and `HIST-6` (`travelTo()` at `src/history/core.ts:463-492` only deletes keys present in `ents[idx].state` and writes back `places.get(targetEntry)`, never deleting computed keys absent from `targetEntry`).
- **TLC (`run-all.mjs`):** 164 checks (112 pass, 52 expected counterexamples). `StoreCore[main]`, `MultiStoreBatch[main]` / `MultiStoreBatch[fixed]`, and `HistoryCore[main]` updated for `5.0.0`; historical `main_9ebb8751` preserves 4.10.0 counterexamples.
- **Trace validation (`trace-validator.mjs`):** 37/37 traces admitted (162 JS transitions), 0 diverged (including new trace `M5` for `FV-500-1`).
- **Property-based tests (`property-tests.mjs`):** 26/29 pass, 3 fail (`PBT-H3`, `PBT-H4`, `PBT-17`; 200 runs each).
- **`5.0.1` patch (PR #552 `d6d2e5bd8`, Release PR #554 `7c170c466`):** plain-value fast path in `src/json/index.ts:33-128` and getter `this` binding fix for `json({ cart: cart.getState() })`; zero changes to `src/core/`, `src/batch/`, `src/history/`, or `src/element/`.
- **Removed in `5.0.0` (PR #530):** `store.setState()`, `(state, previous)` callback arguments, `jods/history` `back/forward/canBack/canForward` aliases, and `jods/remix` + `jods/react-router`.

## Status on main @ 9ebb87513679ca3db7c1401221b523697d392171 (`jods@4.10.0`)

- **Core bug reproductions (`repro-bugs.mjs`):** **2/18 reproduce** (unchanged from `6cd65753a`): `CE-6` (partial: global subscriber only) and `CE-7` (documented behavior, not a bug). Zero regressions or status changes in `4.10.0`.
- **History reproductions (`repro-history.mjs`):** **6/13 reproduce** (+2 controls, unchanged from `6cd65753a`): `HIST-2`..`HIST-7` still reproduce.
- **TLC (`run-all.mjs`):** 152 checks (102 pass, 50 expected counterexamples). `src/core/`, `src/batch/`, and `src/history/` were untouched in `4.10.0`; no TLA+ spec needed semantic changes.
- **Trace validation (`trace-validator.mjs`):** 36/36 traces admitted (158 JS transitions), 0 diverged.
- **Property-based tests (`property-tests.mjs`):** 24/27 pass, 3 fail (`PBT-3`, `PBT-H3`, `PBT-H4`; 200 runs each).
- **4.10.0 changes outside legacy `formal/tla/` reactive-core models:** `jods/html/hydrate` SSR node adoption (#537/#545/#546), `jods/persist` IndexedDB WebKit `pagehide` spill and cross-tab/Back-button preservation (#543/#544), symbol key / `isPersistStorage` fixes (#535 / #317), `sync` open-socket reconnect guard (#540), `patch()` array guard and cookie-key guards (#531), `aria-*` boolean text fix (#533), and React `usePersist` SSR `isLoading` alignment (#532).

## Status on main @ 6cd65753af95eee1eff18648b6a2286ed634f6b3 (`jods@4.9.1`)

- **Core bug reproductions (`repro-bugs.mjs`):** **2/18 reproduce** (down from 5/18 at `97921d84`): `CE-6` (partial: global subscriber only) and `CE-7` (documented behavior, not a bug). Three previously open bugs are now **FIXED**:
  - `FV-CE-1` (`CE-1`): fixed by `e3965a5f` and `19e47849` (per-store batch frame scoping; `MultiStoreBatch[main]` now passes `NoStuckQuietFlag` and `AllStoresNotifiedWhenIdle`; `PBT-6` passes 200/200; `M3` trace admitted).
  - `FV-CE-8` (`CE-8`): fixed by PR #323 (`f2956b61`, `setState()` joins an active batch; `StoreCore[main].NoNotifyInsideBatch` now passes; `PBT-4` passes 200/200).
  - `ISSUE-95-2` (`BUG-95-2`): fixed by PR #314 (`26285272`, top-level and nested key-existence tracking; `DynamicDeps[main].NewKeyNotifiesSubscriber` now passes).
- **History reproductions (`repro-history.mjs`):** **6/13 reproduce** (+2 controls, down from 7/13 at `97921d84`): `HIST-2`..`HIST-7` still reproduce; **`HIST-11` is now FIXED** by PR #323 (`f2956b61`: `history.back()`/`undo()` removes keys added after the target entry).
- **TLC (`run-all.mjs`):** 152 checks (102 pass, 50 expected counterexamples). Historical mode `main_97921d84` preserves all pre-fix counterexamples for `CE-1`, `CE-8`, and `BUG-95-2`.
- **Trace validation (`trace-validator.mjs`):** 36/36 admitted (158 JS transitions), 0 diverged, 0 vacuous.
- **Property-based tests (`property-tests.mjs`):** 24/27 pass, 3 fail (`PBT-3`, `PBT-H3`, `PBT-H4`). Added 5 new passing PBTs for `4.6.0`-`4.9.1` contracts (`PBT-H11` `undo()`/`redo()`, `PBT-13` store-in-store #444, `PBT-14` global sub #499, `PBT-15` `batch()` cleanup #528, `PBT-H12` `Date`/`Map`/`Set` undo #494).
- **Protocol models (`formal/protocols/`):** Separate CI-replayed suite covering `jods/sync` (`SyncPeers`, `SyncList`), `jods/persist` / `jods/persist/local` (`PersistTabs`, `PersistVersions`, `PersistSync`), and `LazyCore`.
- **4.6.0-4.9.1 changes outside legacy `formal/tla/` models:** `#501` concurrent list merge in `jods/persist/local` (covered by `formal/protocols/checkers/random-tabs.mjs`), `#522` Back-button / bfcache persistence, `#473`/`#476` typing undo coalescing, `#490` cross-tab history as one undo step, `#432` subscriberless computed reading history, `#448`/`#491`/`#495` sync fixes, and `#459` core/element/html size refactor.

## Status on main @ 97921d84fc8cecf845b551f5a428f7b668e7d680 (`jods@3.4.0`)

Release PR #256 (`jods@3.4.0`, `97921d84`) shipped reactive `history` navigation, `JodsElement` `static hydrate` + DSD warning + `Node`/`Node[]` render mounting, idle delete tombstone pruning + `diff()` ancestor-pair cycle/DAG detection, `setState()` proxy-target sync, and TypeScript `StoreData<T>` improvements. All previously open core and history bugs remain unchanged on `97921d84`: core repros 5/18, history repros 7/13 (+2 controls), TLC 144 checks (95 PASS, 49 expected CE), trace validation 36/36 admitted (158 JS transitions, 0 diverged, 0 vacuous), and property-based tests 17/22 pass, 5 fail (new `PBT-H10` and `PBT-12` both PASS 200/200 runs).

| Bug / Feature | Status on cdc267c0 (jods@3.3.0) | Status on 97921d84 (jods@3.4.0) |
|---|---|---|
| Reactive `history` navigation (`fedcedab`..`37157624`) | `canBack`/`canForward`/`currentIndex`/`entries` not reactive | **SHIPPED**: reactive getters (`src/history/core.ts:526-591; src/history/pulse.ts:1-68`) and pre-notify write hook (`163-215`) commit navigation state before same-store subscribers run, notify `computed()` and mixed subscribers, and record nested writes; verified by `PBT-H10` (PASS, 200/200; outside current `HistoryCore.tla` scope) |
| `JodsElement` `static hydrate`, DSD warning, and `Node`/`Node[]` render (`dbaa9e4f`, `3848d44b`, `a1c1210a`, `826842df`, `f1a552b3`) | no hydrate skip; only `jods/html` or imperative `render()` | **SHIPPED**: first-connect hydrate skip + dirty tracking (`src/element/index.ts:281-284, 338-350, 352-365, 379`), open DSD dev warning (`295-302`), and `Node`/`Node[]`/`null`/`false` render mounting (`378-396`); outside `ElementBinding.tla` scope; line refs refreshed |
| Delete tombstone pruning & `diff()` ancestor-pair cycle detection (`a7370b0b`, `d7f10f1e`, `71d460a9`) | delete tombstones never pruned; `diff()` treated shared DAG refs as cycles | **SHIPPED**: `pruneIdleTombstones` (`src/core/store/traps/helpers.ts:31-46`, `delete.ts:35,41`, `subscription.ts:276`) prunes idle `__del` tombstones while keeping tombstones held by signal subscribers or `sd`; `diff()` (`src/diff/index.ts:7-12, src/diff/walk.ts:8-91`) uses ancestor-pair cycle detection; verified by `PBT-12` (PASS, 200/200) |
| `setState()` proxy-target sync & read-only computed warning (`68600702`) | `setState_impl` did not call `Reflect.set(target, key, raw)` | **SHIPPED**: `setState_impl` (`src/core/store/state.ts:60-112,166`) syncs writes onto proxy `target` and warns in dev on read-only computed keys (`128-142`); verified by `PBT-12` (PASS, 200/200) |
| TypeScript `StoreData<T>` & inference fixes (`c625955f`, `125e69f4`) | partial computed key / `h()` / root inference | **SHIPPED**: type-level improvements in `src/core/store/types.ts`, `src/h/index.ts`, `src/element/index.ts` (outside TLA+ runtime scope) |
| All prior tracked bugs (CE-1..CE-14, BUG-95-2, BUG-120-2/3, HIST-1..HIST-11, #201/#203/#204/#205/#213/#218/#225/#234/#237) | see table below | unchanged (core 5/18 reproduce, history 7/13 reproduce, 144 TLC checks 95 PASS / 49 expected CE, 36/36 traces admitted) |

## Status on main @ cdc267c0b12572804d3ed07bcee4762b800dd62e (`jods@3.3.0`)

JS reproductions on `cdc267c0` (`results/repro-bugs.json`, `results/repro-history.json`, `jods@3.3.0`). Core reproductions: **5/18 reproduce** (unchanged from `81a06e9c`). History: **7/13 reproduce** (+2 controls, unchanged from `81a06e9c`). Property-based tests: **15/20 pass, 5 fail** (added `PBT-11` for #234, PASS 200/200). Changes versus `81a06e9c`:

| Bug / Feature | Status on 81a06e9c (jods@3.2.0) | Status on cdc267c0 (jods@3.3.0) |
|---|---|---|
| #237 Lean `jods/persist/indexeddb` subpath | not present | **SHIPPED** in PR #237 (`cc29673a`, `048265f1`, `630ee7b4`, 1.2 kB cap): lean IndexedDB persistence subpath (`src/persist/indexeddb.ts`, opens without hardcoded version, closes on `versionchange`; outside current TLA+ scope) |
| #234 Lean `jods/persist/local` & `jods/persist/session` subpaths + nested `computed()` merge + prototype-key filter | `jods/persist` only; no prototype-key filter | **SHIPPED** in PR #234 (`179ebbab`): lean local/session subpaths (`src/persist/{local,session,web-storage}.ts`), nested object/array merge preserving live `computed()` on load, and filtering of `__proto__`, `constructor`, and `prototype` keys in both `web-storage.ts` and `utils.ts`; verified by `PBT-11` (PASS, 200/200; subpaths outside current TLA+ scope) |
| #225 `JodsElement.define()` dev ordering warning | no warning if `define()` ran before `static props` / `static shadow` | **SHIPPED** in PR #225 (`b4b30090`): dev-only microtask warning in `src/element/index.ts:158-208` (outside TLA+ scope); `ElementBinding.tla` line refs refreshed (`connectedCallback` `243-280`, `_paint` `291-329`, `_q` `209-216`) |
| All prior tracked bugs (CE-1..CE-14, BUG-95-2, BUG-120-2/3, HIST-1..HIST-11, #201/#203/#204/#205/#213/#218) | see table below | unchanged (core 5/18 reproduce, history 7/13 reproduce, 144 TLC checks 95 PASS / 49 expected CE, 36/36 traces admitted) |

TLC mode `main` now models `97921d84` (`jods@3.4.0`). Historical modes `main_fc01b76f` (`HistoryCore` pre-#206 10 ms `isTimeTraveling` window), `main_25abae0f` (`HistoryCore` pre-#116), and `main_40597ec` (`StoreCore`, `MultiStoreBatch`, `HistoryCore`) keep earlier behaviours for comparison.

## Status on main @ 81a06e9c4cfea8043bdfdd049664fc71c220f1c8 (`jods@3.2.0`)

JS reproductions on `81a06e9c` (`results/repro-bugs.json`, `results/repro-history.json`, `jods@3.2.0`). Core reproductions: **5/18 reproduce** (unchanged from `2f11d16d`). History: **7/13 reproduce** (+2 controls, unchanged from `2f11d16d`). Property-based tests: **14/19 pass, 5 fail** (added `PBT-10` for #218 / PR #221, PASS 200/200; expanded `PBT-H9` to also exercise `forward()`, PASS 200/200). Changes versus `2f11d16d`:

| Bug / Feature | Status on 2f11d16d (jods@3.1.1) | Status on 81a06e9c (jods@3.2.0) |
|---|---|---|
| #218 `store.setState()` stale `json(store)` inside subscribers (`subscribe()`/`onUpdate()`/`persist`/`history`/`sync`) | `bumpStoreGen(sc)` ran in `get.ts` after `setState_impl` notified subscribers | **FIXED** in PR #221 (`145f99a0`): `bumpStoreGen(sc)` moved into `setState_impl` (`src/core/store/state.ts:60-112`) before subscriber notification; verified by `PBT-10` (PASS, 200/200) |
| #213 `JodsElement.render()` zero-config auto-tracking | required explicit `store`/`stores` declaration | **SHIPPED** in PR #217 (`36c5088d`, `0 B` core delta): auto-tracking fallback in `src/element/index.ts:264-277` and teardown in `_q` (`163-170`); `ElementBinding.tla` line refs refreshed (`connectedCallback` `197-234`, `_paint` `245-283`); auto-tracking fallback noted as outside current model scope |
| All prior tracked bugs (CE-1..CE-14, BUG-95-2, BUG-120-2/3, HIST-1..HIST-11, #201/#203/#204/#205) | see table below | unchanged (core 5/18 reproduce, history 7/13 reproduce, 144 TLC checks 95 PASS / 49 expected CE, 36/36 traces admitted) |

TLC mode `main` now models `81a06e9c` (`jods@3.2.0`). Historical modes `main_fc01b76f` (`HistoryCore` pre-#206 10 ms `isTimeTraveling` window), `main_25abae0f` (`HistoryCore` pre-#116), and `main_40597ec` (`StoreCore`, `MultiStoreBatch`, `HistoryCore`) keep earlier behaviours for comparison.

## Status on main @ 2f11d16d62d97d2af04785121cff5cc45ccfeb20 (`jods@3.1.1`)

JS reproductions on `2f11d16d` (`results/repro-bugs.json`, `results/repro-history.json`, `jods@3.1.1`). Core reproductions: **5/18 reproduce** (unchanged from `fc01b76f`). History: **7/13 reproduce** (+2 controls; down from 8/13 at `fc01b76f`: `HIST-1` is fixed in PR #206 / #201). Property-based tests: **13/18 pass** (`PBT-H5` flipped PASS; added `PBT-H9` and `PBT-9`, both PASS 200/200). Changes versus `fc01b76f`:

| Bug | Status on fc01b76f (jods@3.1.0) | Status on 2f11d16d (jods@3.1.1) |
|---|---|---|
| HIST-1 / #201 write after back()/travelTo() dropped (+ computed() listener re-attach) | reproduced (10 ms setTimeout window; PBT-H5 FAIL) | **FIXED** in PR #206 (`94119329`): `store.getState()` read before guard (`core.ts:72`), `lastProcessedState` refreshed after restore (`core.ts:283`), `isTimeTraveling = false` cleared synchronously in `finally` (`core.ts:290`). `HIST-1` -> `NOT_REPRO`; `PBT-H5` and `PBT-H9` PASS; `HistoryCore[main]` `StateMatchesCurrentEntry` & `RecordingConsistent` PASS |
| #203 json(store) stale cross-store computed() on STORE_GEN cache hit | stale until local store gen bumped | **FIXED** in PR #209 (`8507da28`): `src/json/index.ts` tracks computed paths and re-reads them in `refreshComputed()` while keeping cached root when unchanged; verified by `PBT-9` (PASS, 200/200) |
| #204 jods/persist "Symbol()" leak + computed() on save/load | reproduced (outside current TLA+ scope) | **FIXED** in PR #212 (`6f7c781d`): metadata moved to `WeakMap` and `computed()` skipped on save/load (`src/persist/utils.ts`; outside current TLA+ scope) |
| #205 jods/sync computed() in diff/patch + throttle:0 array-deletion echo | reproduced (outside current TLA+ scope) | **FIXED** in PR #215 (`0a618535`): `computed()` omitted from sync diffs/patches and remote-patch echo suppressed (`src/sync/{computed,core,patch}.ts`; outside current TLA+ scope) |
| CE-5 subscriber snapshot raw computed fn | FIXED for subscriber snapshots (PR #199) | FIXED for subscriber snapshots |
| HIST-10 nested writes / array mutations not recorded | FIXED (PR #198) | FIXED |
| CE-6 empty / no-op batch notifies | PARTIALLY FIXED (global still notified) | unchanged: dependency-tracking subscriber not notified; global subscriber still notified (low-severity open bug) |
| HIST-9 computed assigned inside batch not registered | FIXED | FIXED (`traps/set.ts:86-91`) |
| CE-2 peer write inside other store's batch | FIXED | FIXED |
| CE-1 nested cross-store batch | PARTLY FIXED | PARTLY FIXED (unchanged): later ordinary writes on the inner store are still dropped |
| CE-7, CE-8, BUG-95-2 | reproduce | still reproduce (CE-7 documented behavior, CE-8 real open bug, BUG-95-2 genuine bug) |
| HIST-8 (#116 throttleMs) | FIXED (PR #116, `jods@2.4.0`) | FIXED |
| ISSUE-118 (node16/nodenext .d.ts) | FIXED (PR #118, `jods@2.4.0`) | FIXED |
| HIST-2..HIST-7, HIST-11 | reproduce | still reproduce (HIST-11: top-level added key survives `back()`; nested added key is removed by `back()`) |
| #105 element multi-store initial paint | FIXED (PR #108, PR #190 define()) | FIXED |

## Status on main @ 40597ec8fb8f202fc3e4bcc6b9bc0f96cbab1615

JS reproductions on `40597ec` (`results/repro-bugs.json`, `results/repro-history.json`). Changes versus `f4c60f9`:

| Bug | Status on f4c60f9 | Status on 40597ec |
|---|---|---|
| BUG-120-2 array length computed | STILL REPRODUCING | FIXED (PR #121, merged 2026-12-19 9:31 AM CT) |
| BUG-120-3 nested computed replace | STILL REPRODUCING | FIXED (PR #121) |
| HIST-10 nested writes / array mutations not recorded | 5/5 nested/array changes not recorded | 4/5 not recorded: a nested-only batch is now recorded |
| All other repros | see table below | unchanged |

TLC mode `main` now models 40597ec, so `ComputedEdgeCases` mode `main` passes `ArrayLengthComputedFresh`, `NestedComputedReplaceFresh` and `DeleteRefreshesComputed`; the historical mode `main_f4c60f9` still fails the first two. Status labels `fixed_in_open_pr` below refer to PRs #94, #100 and #108, which were still open on 2026-12-19. CE-6 (low-severity) and CE-8 are real open bugs on main @ 40597ec: both still reproduce, although fixes are proposed in open PRs #97 and #101. Council rulings (2026-12-19): BUG-95-2 is a genuine bug (GitHub issue #95 is closed, but the behavior still reproduces on 40597ec); CE-5 is a contract/doc mismatch (`types.ts:9-11` promises "Get a JSON-serializable snapshot of the current state", while `getState()` returns raw computed functions; whether to evaluate computeds or update the JSDoc is a call for Clay given the 5 kB `{ store }` bundle cap); CE-7 is documented behavior / doc clarification, not a bug (`docs/docs/batch.md` explicitly says pre-throw writes apply; the docs just omit saying subscribers are notified); HIST-10 is a design/bundle trade-off for Clay rather than an unambiguous bug. PR #107, #109, #121, #125, #128, #134 and #135 are merged.

## Status on main @ f4c60f9ba852bab0fea2bdd8a6dd1621a09f6461

Old bug status on `f4c60f9` (JS reproductions in `checkers/repro-bugs.mjs`, results in `results/repro-bugs.json`):

| Bug | Status on f4c60f9 |
|---|---|
| CE-1 nested cross-store batch | PARTLY FIXED: inner batched write delivered, later ordinary writes on inner store still dropped (`seenB=[0,1]` after b=2,b=3; later `storeB.batch` flushes) |
| CE-2 peer write inside other store's batch | FIXED |
| CE-3 / CE-4 (#120 item 1) computed stale in/after batch | FIXED |
| CE-5 snapshot raw computed | contract/doc mismatch (unchanged behavior) |
| CE-6 empty batch notifies | STILL REPRODUCING (real open bug on main) |
| CE-7 throwing batch | documented behavior / doc clarification, not a bug (unchanged behavior) |
| CE-8 setState inside batch notifies | STILL REPRODUCING (real open bug on main) |
| CE-9 throwing initial subscribe leak | FIXED (old repro could not distinguish unsubscribe from leak; check rewritten) |
| CE-10 skipInitialCall | FIXED |
| CE-11 conditional deps (#95 item 1) | FIXED |
| CE-12 setState after nested write | FIXED |
| CE-13 delete leaves computed stale | FIXED |
| CE-14 re-entrant write | not a bug (unchanged) |
| PBT-2 first-write double notify | FIXED |
| BUG-95-2 new top-level key | STILL REPRODUCING |
| BUG-120-2 array length computed | STILL REPRODUCING |
| BUG-120-3 nested computed replace | STILL REPRODUCING |
| #105 element paints | stale branch deps fixed; multi-store connect still 2 initial paints (#108) |

### History findings (HistoryCore counterexamples and independent review 2; reproduced in JS by `checkers/repro-history.mjs`)

| ID | Finding | JS | Source |
|---|---|---|---|
| HIST-1 | Write within ~10ms after back()/travelTo() is silently not recorded (isTimeTraveling reset via setTimeout 10ms) | REPRODUCED (confirmed bug) | HistoryCore.StateMatchesCurrentEntry / RecordingConsistent; core.ts:241, 270-276, 64-69 |
| HIST-2 | back() to an entry before a computed was defined still restores that computed (definitions[0] fallback; restore never removes) | REPRODUCED (confirmed bug) | HistoryCore.ComputedMatchesHistoryPosition; computed-registry.ts:125-128, core.ts:304 |
| HIST-3 | travelTo() an index after delete s.dbl resurrects the deleted computed (no tombstone recorded) | REPRODUCED | HistoryCore.ComputedMatchesHistoryPosition; traps/delete.ts:27 (ck.delete, no registry tombstone), core.ts:298-311 |
| HIST-4 | Two computed definitions assigned at the same history index: travel restores the earlier one | REPRODUCED | computed-registry.ts:117-122 (strict > keeps first of equal historyIndex) |
| HIST-5 | After clear(), a redefined computed is stamped with the stale pre-clear registry index; back() restores the old definition | REPRODUCED | core.ts:368-385 (clear does not call setStoreHistoryIndex), computed-registry.ts:70 |
| HIST-6 | After maxEntries trimming, a computed defined at the newest entry is stamped with the pre-trim index; travel to older entries restores it | REPRODUCED (confirmed bug) | core.ts:197 (setStoreHistoryIndex before trim) vs core.ts:204-213 (trim) |
| HIST-7 | Computed defined on a future branch that is truncated by a new write is still restored on the new branch | REPRODUCED | core.ts:186-189 (truncate future entries; registry not truncated) |
| HIST-8 | options.throttleMs > 0 does not coalesce writes; every write creates an entry | **NOT_REPRO (FIXED in PR #116 / `7a25a6c0`, `jods@2.4.0`)** | core.ts:40-46, 135-178, 284, 382, 398, 430, 454 (throttleMs coalesces writes into a trailing snapshot) |
| HIST-9 | Computed assigned inside store.batch() is not registered for history; after overwriting it with a plain value (which records a new entry), travel back does not restore it | FIXED on a2af28f (reproduced on 40597ec) | traps/set.ts:86-91 (computed assignment registers the definition, also inside a batch since a2af28f) |
| HIST-10 | Nested writes, nested deletes and array mutations are usually not recorded as history entries (blind review H-NEW-A) | REPRODUCED (design/bundle trade-off for Clay, not an unambiguous bug; not modeled by HistoryCore) | core.ts:140-159 (prevState is the shallow pb.value snapshot sharing nested references) |
| HIST-11 | back()/travelTo() does not remove top-level keys added after the target entry; the next write records an entry containing the leftover key (blind review H-NEW-B) | REPRODUCED (new history bug; not modeled by HistoryCore) | core.ts:254 (restore via setState); state.ts:90-114 (setState only writes keys present in the snapshot) |

#### History findings: classification and proposed grouping

No GitHub issues have been filed from this work. Before filing, search open and closed issues, including #105 and #116.

| Group | Findings | Classification |
|---|---|---|
| History drops writes inside the ~10 ms isTimeTraveling window | HIST-1 | confirmed bug |
| Time-travel restore of computed definitions does not match the definition live at the target index (registry lookup: definitions[0] fallback, first on ties, no tombstones, restore never removes; registry index drift after clear, trimming, branch truncation) | HIST-2, HIST-3, HIST-4, HIST-5, HIST-6, HIST-7 | confirmed bugs, one shared cause area |
| computed() assigned inside store.batch() is not registered in ck or the history registry | HIST-9 | confirmed bug (could go under #120) |
| throttleMs coalescing (#116) | HIST-8 | **fixed on main** in PR #116 / `jods@2.4.0` (`7a25a6c0`) |
| Nested writes / array mutations not recorded | HIST-10 | design/bundle trade-off for Clay (not an unambiguous bug) |
| Undo does not remove top-level keys added later | HIST-11 | new history bug found by independent review 2 |

HIST-11 notes: the added-key case reproduces for top-level keys. In the same check, a nested added key (`s.o.y = 2`, recorded by a later top-level write) did NOT survive `back()`, and a deleted top-level key WAS restored by `back()`. So the confirmed part is "undo does not remove added top-level keys".


## Summary Table

| ID | Description | Status | Coverage | Model / Property | Source (`file:lines`) |
|---|---|---|---|---|---|
| [ISSUE-70](https://github.com/clamstew/jods/issues/70) | store.batch() did not coalesce subscriber notifications | `fixed_on_main` | **covered** | `tla/NestedAndNotify.tla` (BatchCoalescesToSingleNotify) | `src/batch/index.ts:94-219 (batch, flushOuterBatchNotifications)` |
| [ISSUE-72](https://github.com/clamstew/jods/issues/72) | Nested writes did not notify whole-store store.subscribe() subscribers | `fixed_on_main` | **covered** | `tla/NestedAndNotify.tla` (WholeStoreNotifiedOnNestedWrite) | `src/core/store/traps/set.ts:1-49 (setTrap nested write bubbling)` |
| [ISSUE-95-1](https://github.com/clamstew/jods/issues/95) | Conditional dependency reads in subscribe() are not re-tracked when a branch flips (CE-11) | `fixed_on_main` | **covered** | `tla/DynamicDeps.tla` (ConditionalDepNotifiesAfterBranchFlip) | `src/core/store/subscription.ts:59-106 (subscribe_impl, trackingCallback)` |
| [ISSUE-95-2](https://github.com/clamstew/jods/issues/95) | Subscriber reading a not-yet-present key (s.c) is skipped when that key is added (BUG-95-2) | `reproduces_on_main; issue #95 closed` | **covered** | `tla/DynamicDeps.tla` (NewKeyNotifiesSubscriber) | `src/core/store/traps/set.ts:1-49 (new key signal creation)` |
| [ISSUE-95-3](https://github.com/clamstew/jods/issues/95) | Missing try/finally in subscribe_impl leaks currentSubscriber and busy on throw (CE-9) | `fixed_on_main` | **covered** | `tla/DynamicDeps.tla` (NoLeakedTrackingAfterThrow) | `src/core/store/subscription.ts:95-106 (subscribe_impl initial call without try/finally)` |
| [ISSUE-120-1](https://github.com/clamstew/jods/issues/120) | Computed freshness: mid-batch stale read (CE-4) and chained computed stale after batch commit (CE-3) | `fixed_on_main` | **covered** | `tla/ComputedCore.tla` (C1FreshMidBatch, C2FreshOutsideBatch) | `src/computed/index.ts:1-196 (computed getter, markDirty)` |
| [ISSUE-120-2](https://github.com/clamstew/jods/issues/120) | Computed on array .length via saved ref or length-growing index assign stays stale | `fixed_on_main` | **covered** | `tla/ComputedEdgeCases.tla` (ArrayLengthComputedFresh) | `src/core/store/traps/get.ts:1-88 (array mutator wrapper)` |
| [ISSUE-120-3](https://github.com/clamstew/jods/issues/120) | Replacing a nested plain property with computed() leaves readers at the old plain value | `fixed_on_main` | **covered** | `tla/ComputedEdgeCases.tla` (NestedComputedReplaceFresh) | `src/core/store/traps/set.ts:1-49 (nested computed assignment)` |
| [ISSUE-84-SKIP](https://github.com/clamstew/jods/issues/84) | subscribe(fn, { skipInitialCall: true }) never tracks deps and never fires on proxy writes (CE-10) | `fixed_on_main` | **covered** | `tla/StoreCore.tla` (LatestStateWhenIdle) | `src/core/store/subscription.ts:51,95-106 (skipInitialCall branch)` |
| [ISSUE-84-DOUBLE](https://github.com/clamstew/jods/issues/84) | First direct proxy write (and s.count++) notifies a key-tracking subscriber twice (PBT-2) | `fixed_on_main` | **covered** | `tla/NestedAndNotify.tla` (AtMostOneNotifyPerWrite) | `src/core/store/subscription.ts:66-71 (trackingCallback __gen check skipped when gen === 0)` |
| [ISSUE-105-BATCH-OVERNOTIFY](https://github.com/clamstew/jods/issues/105) | store.batch() notifies unrelated subscribers and empty batch notifies all subscribers (CE-6) | `open bug on main @ a8e0affb (low-severity); PR #97 merged; partially fixed (global subscribers still notified)` | **covered** | `tla/StoreCore.tla` (NoSpuriousEmptyBatchNotify) | `src/batch/index.ts:94-128 (flushOuterBatchNotifications iterates all subscribers)` |
| [FV-CE-1](https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/batch.ts) | Nested cross-store batch leaves inner store STORE_QUIET stuck true, dropping later ordinary writes | `open` | **covered** | `tla/MultiStoreBatch.tla` (NoStuckQuietFlag) | `src/batch/index.ts:162-219, src/core/batch-hook.ts:18-20 (global batchStack, STORE_QUIET restore)` |
| [FV-CE-2](https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/batch.ts) | Write to storeB inside storeA.batch() drops storeB subscriber notification | `fixed_on_main` | **covered** | `tla/MultiStoreBatch.tla` (AllStoresNotifiedWhenIdle) | `src/batch/index.ts:162-219, src/core/batch-hook.ts:19-30 (isBatchingStore / global batchStack)` |
| [FV-CE-8](https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/state.ts) | store.setState() inside store.batch() notifies immediately mid-batch and again at commit | `open bug on main @ a8e0affb; PR #101 merged; still reproduces` | **covered** | `tla/StoreCore.tla` (NoNotifyInsideBatch) | `src/core/store/state.ts (setState_impl notifies without checking batch)` |
| [FV-CE-12](https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/state.ts) | setState() after a nested write skips whole-store subscriber due to stale __gen | `fixed_on_main` | **covered** | `tla/NestedAndNotify.tla` (SetStateNotifiesAfterNestedWrite) | `src/core/store/state.ts (bumpStoreGen called after setState_impl notifies)` |
| [FV-CE-13](https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/traps/delete.ts) | delete s.x leaves dependent computed stale even after x is re-added | `fixed_on_main` | **covered** | `tla/ComputedEdgeCases.tla` (DeleteRefreshesComputed) | `src/core/store/traps/delete.ts:1-35 (deletePropertyTrap does not mark dependent computeds dirty)` |
| [ISSUE-105-ELEMENT-PAINT](https://github.com/clamstew/jods/issues/105) | JodsElement.connectedCallback() paints once per store (N paints) and keeps stale branch deps | `fixed_on_main` (PR #108 merged in 9cd55ec) | **covered** | `tla/ElementBinding.tla` (SingleInitialPaint, NoStaleBranchPaints) | `src/element/index.ts:38-73, 84-107 (connectedCallback, _paint)` |
| [FV-CE-7](https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/docs/docs/batch.md) | [Documented behavior / doc clarification, not a bug] Throwing store.batch() applies pre-throw writes and notifies subscribers | `documented_behavior_doc_clarification` | **covered** | `tla/StoreCore.tla` (NoNotifyOnThrowingBatch) | `src/batch/index.ts:209-214 (error path still flushes)` |
| [FV-CE-5](https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/state.ts) | [Contract/doc mismatch] getState snapshot holds raw computed function instead of evaluated value | `contract_doc_mismatch` | **partly_covered** | `tla/ComputedCore.tla` (BatchSnapshotFresh) | `src/core/store/state.ts:52-70 (getState_impl)` |
| [FV-CE-14](https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/subscription.ts) | [Not reproduced] Re-entrant write while busy guard is active | `not_reproduced` | **partly_covered** | `tla/StoreCore.tla` (LatestStateWhenIdle) | `src/core/store/subscription.ts:59-86,162-171 (busy guard)` |
| [PR-101-ARRAY-STALE-INDEX](https://github.com/clamstew/jods/pull/121) | Array mutators (shift/unshift/sort/reverse) leave stale index signals; setState stores raw proxies | `fixed_on_main` | **partly_covered** | `tla/ComputedEdgeCases.tla` (ArrayLengthComputedFresh) | `src/core/store/traps/get.ts:1-88 (array mutators)` |
| [PR-94-SUBSCRIBER-THROW-SNAP](https://github.com/clamstew/jods/pull/94) | Writes inside subscribers & throwing subscribers during COW snapshot delivery could leave STORE_SNAP stuck | `fixed_on_main` | **partly_covered** | `tla/StoreCore.tla` (CleanFlagsWhenIdle) | `src/core/store/subscription.ts (notifySubscribersForProxySet / COW snapshot delivery)` |
| [ISSUE-116](https://github.com/clamstew/jods/issues/116) | jods/history throttleMs option is stored but unused | `fixed_on_main (PR #116 / jods@2.4.0)` | **covered** | `tla/HistoryCore.tla` (ThrottleCoalescesWrites) | `src/history/core.ts:36-42,105-148,245,342,358,390,414 (throttleMs coalescing, flush on navigation/clear, cancel on destroy; fixed in 7a25a6c0)` |
| [PR-46-HISTORY-COMPUTED](https://github.com/clamstew/jods/pull/46) | jods/history time-travel restore lost or misapplied computed definitions | `fixed_on_main` | **covered** | `tla/HistoryCore.tla` (ComputedMatchesHistoryPosition) | `src/history/core.ts:302-336 (re-applying computed definitions on history travel)` |
| [PR-100-MOVED-SUBTREE](https://github.com/clamstew/jods/pull/100) | Cached nested child proxy retained stale objectToPath after array move or shared reassignment (s.b = s.a) | `fixed_on_main` | **uncovered** | - | `src/core/store/traps/get.ts (nested proxy cache / objectToPath)` |
| [PR-97-SETTABLE-COMPUTED-REPLACE](https://github.com/clamstew/jods/pull/97) | Replacing a settable computed inside store.batch() could desync signal and target | `fixed_on_main` | **uncovered** | - | `src/batch/index.ts (settable computed changes Map)` |
| [ISSUE-124](https://github.com/clamstew/jods/issues/124) | GitHub installs ship without dist/ (jods and jods/element unresolvable) | `fixed_on_main` | **outside_formal_modeling** | - | `package.json (files, prepublishOnly, prepare)` |
| [ISSUE-118](https://github.com/clamstew/jods/issues/118) | dist/*.d.ts extensionless relative imports break TypeScript moduleResolution node16/nodenext | `fixed_on_main (PR #118 / jods@2.4.0)` | **outside_formal_modeling** | - | `vite.config.ts (vite-plugin-dts)` |
| [ISSUE-105-HISTORY-ACTIVE](https://github.com/clamstew/jods/issues/105) | jods/history defaulted active to false in production builds due to NODE_ENV replacement | `fixed_on_main` | **outside_formal_modeling** | - | `src/history/core.ts:47 (this.active = options.active ?? true)` |
| [ISSUE-105-TYPES-COMPUTED](https://github.com/clamstew/jods/issues/105) | TypeScript rejects assigning computed() onto typed Store<T> properties across entry points | `fixed_on_main` | **outside_formal_modeling** | - | `src/types.ts` |
| [PR-42-44-45-TYPINGS](https://github.com/clamstew/jods/pull/42) | Broken import paths in React/Preact/Remix TypeScript definitions (v1.1.1-v1.1.4) | `fixed_on_main` | **outside_formal_modeling** | - | `vite.config.ts` |
| [PR-49-PROCESS-ENV](https://github.com/clamstew/jods/pull/49) | Published dist/ referenced process.env, throwing process is not defined in browsers | `fixed_on_main` | **outside_formal_modeling** | - | `vite.config.ts` |
| [PR-48-62-75-DEBUG-LOGS](https://github.com/clamstew/jods/pull/48) | Leftover console.log calls in store()/computed() and debug string leaks in production bundles | `fixed_on_main` | **outside_formal_modeling** | - | `src/core/store/state.ts` |
| [ISSUE-25](https://github.com/clamstew/jods/issues/25) | Missing dev-only runtime warnings for non-JSON-serializable values in store()/defineStore() | `fixed_on_main` | **outside_formal_modeling** | - | `src/core/store/core.ts (dev serializability check)` |
| [ISSUE-105-DOCS](https://github.com/clamstew/jods/issues/105) | Documentation drift (history API, broken links, hydration #418, sidebar nav) | `fixed_on_main` | **outside_formal_modeling** | - | `docs/` |
| [ISSUE-649](https://github.com/clamstew/jods/issues/649) | jods/history redo or forward travelTo() across delete s.computed resurrects the deleted computed (HIST-3; introduced by PR #639 at e434023bb; fixed in jods@6.1.0 via PR #650, commit 7ffe91858) | `fixed_on_main` | **covered** | `tla/HistoryCore.tla` (HistoryCore[v600].DeletedComputedNotResurrected, AddedFunctionSurvivesTravel, ComputedMatchesHistoryPosition) | `src/history/core.ts:6, 13, 20, 31, 101, 149, 154, 158` |

## Detailed Classifications & TLC Results

### ISSUE-70: store.batch() did not coalesce subscriber notifications
- **Link:** https://github.com/clamstew/jods/issues/70 (related: https://github.com/clamstew/jods/pull/77)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/batch.ts:65-198 (batch, flushOuterBatchNotifications)`; `src/core/store/signal.ts:26-80 (notificationDeferralDepth, flushDeferredSignalNotifications)`
- **Model:** `tla/NestedAndNotify.tla` | **Actions:** `BeginBatch`, `ProxyWriteCount`, `CommitBatch` | **Properties:** `BatchCoalescesToSingleNotify`
- **TLC Results:** `pre_77`: FAIL (gen=629, distinct=262); `main_e857da1`: PASS (gen=947, distinct=466); `fixed`: PASS (gen=632, distinct=285)
- **Notes:** Modeled both pre-#77 (uncoalesced per-write notify inside batch) and post-#77 coalesced flush. TLC produces a counterexample on pre_77 and proves BatchCoalescesToSingleNotify on main_e857da1 and fixed.

### ISSUE-72: Nested writes did not notify whole-store store.subscribe() subscribers
- **Link:** https://github.com/clamstew/jods/issues/72 (related: https://github.com/clamstew/jods/pull/79)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/traps/set.ts:1-49 (setTrap nested write bubbling)`; `src/core/store/subscription.ts:195-248 (notifySubscribersForProxySet)`
- **Model:** `tla/NestedAndNotify.tla` | **Actions:** `NestedWrite` | **Properties:** `WholeStoreNotifiedOnNestedWrite`
- **TLC Results:** `pre_79`: FAIL (gen=25, distinct=20); `main_e857da1`: PASS (gen=947, distinct=466); `fixed`: PASS (gen=632, distinct=285)
- **Notes:** Modeled pre-#79 nested writes skipping whole-store subscribers vs #79 bubbling notification. TLC fails on pre_79 and passes on main_e857da1 and fixed.

### ISSUE-95-1: Conditional dependency reads in subscribe() are not re-tracked when a branch flips (CE-11)
- **Link:** https://github.com/clamstew/jods/issues/95 (related: https://github.com/clamstew/jods/pull/107)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/subscription.ts:59-106 (subscribe_impl, trackingCallback)`
- **Model:** `tla/DynamicDeps.tla` | **Actions:** `SubscribeCond`, `WriteA`, `WriteB` | **Properties:** `ConditionalDepNotifiesAfterBranchFlip`
- **TLC Results:** `main_e857da1`: FAIL (gen=301, distinct=129); `hypothetical_fix_all_95`: PASS (gen=229, distinct=64)
- **Notes:** Fully modeled in DynamicDeps.tla (and also triggered in StoreCore.tla LatestStateWhenIdle). Fixed repro CE-11 confirms bug on main e857da1.

### ISSUE-95-2: Subscriber reading a not-yet-present key (s.c) is skipped when that key is added (BUG-95-2)
- **Link:** https://github.com/clamstew/jods/issues/95 (related: https://github.com/clamstew/jods/pull/107)
- **Status:** `reproduces_on_main; issue #95 closed` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/traps/set.ts:1-49 (new key signal creation)`; `src/core/store/subscription.ts:59-106 (subscribe_impl)`
- **Model:** `tla/DynamicDeps.tla` | **Actions:** `SubscribeCond`, `AddNewKeyC` | **Properties:** `NewKeyNotifiesSubscriber`
- **TLC Results:** `main_e857da1`: FAIL (gen=120, distinct=65); `hypothetical_fix_all_95`: PASS (gen=229, distinct=64)
- **Notes:** Modeled dynamic addition of top-level key c after key a is tracked. Reproduced in JS (BUG-95-2) on e857da1; TLC fails on main_e857da1 and passes on hypothetical_fix_all_95. Council ruling (2026-12-19): genuine bug. The subscriber reads `s.c` (`{ a: s.a, c: s.c }`), and adding `s.c = 42` does not notify it. GitHub issue #95 is closed, but this behavior still reproduces on main @ `7ba791bd`.

### ISSUE-95-3: Missing try/finally in subscribe_impl leaks currentSubscriber and busy on throw (CE-9)
- **Link:** https://github.com/clamstew/jods/issues/95 (related: https://github.com/clamstew/jods/pull/107)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/subscription.ts:95-106 (subscribe_impl initial call without try/finally)`; `src/core/store/signal.ts:7-25 (currentSubscriber, setCurrentSubscriber)`
- **Model:** `tla/DynamicDeps.tla` | **Actions:** `SubscribeThrows`, `ExternalReadB` | **Properties:** `NoLeakedTrackingAfterThrow`
- **TLC Results:** `main_e857da1`: FAIL (gen=105, distinct=49); `hypothetical_fix_all_95`: PASS (gen=229, distinct=64)
- **Notes:** Models both the leaked flags and an observable ExternalReadB that attaches the dead subscriber. Also checked by StoreCore.CleanFlagsWhenIdle. Repro CE-9 fixed to genuinely assert the leak.

### ISSUE-120-1: Computed freshness: mid-batch stale read (CE-4) and chained computed stale after batch commit (CE-3)
- **Link:** https://github.com/clamstew/jods/issues/120 (related: https://github.com/clamstew/jods/pull/121, https://github.com/clamstew/jods/pull/123)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/computed.ts:66-157 (computed getter, markDirty)`; `src/core/store/signal.ts:95-120 (createSignal.write deferral)`; `src/core/batch.ts:65-115 (flushOuterBatchNotifications)`
- **Model:** `tla/ComputedCore.tla` | **Actions:** `ReadC1`, `ReadC2`, `WriteX`, `BeginBatch`, `CommitBatch` | **Properties:** `C1FreshMidBatch`, `C2FreshOutsideBatch`
- **TLC Results:** `main_e857da1`: FAIL (C1FreshMidBatch gen=310/186; C2FreshOutsideBatch gen=556/323)
- **Notes:** Directly modeled in ComputedCore.tla and validated by tightened ComputedCoreTrace.tla (without -1 wildcard). Fixed by PR #121, merged into main on 2026-12-19 at 9:31 AM CT (PR #123 is closed and unmerged). Note CE-3 recovers after a later outside-batch write to x.

### ISSUE-120-2: Computed on array .length via saved ref or length-growing index assign stays stale
- **Link:** https://github.com/clamstew/jods/issues/120 (related: https://github.com/clamstew/jods/pull/121)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/traps/get.ts:1-88 (array mutator wrapper)`; `src/core/store/traps/set.ts:1-49 (index assignment)`
- **Model:** `tla/ComputedEdgeCases.tla` | **Actions:** `ReadCLen`, `ArrayPush` | **Properties:** `ArrayLengthComputedFresh`
- **TLC Results:** `main_e857da1`: FAIL (gen=73, distinct=56); `fixed_pr121`: PASS (gen=243, distinct=124); `fixed_all`: PASS (gen=228, distinct=109)
- **Notes:** Modeled in ComputedEdgeCases.tla and reproduced in JS (BUG-120-2 via saved array ref). TLC fails on main_e857da1 and passes on fixed_pr121.

### ISSUE-120-3: Replacing a nested plain property with computed() leaves readers at the old plain value
- **Link:** https://github.com/clamstew/jods/issues/120 (related: https://github.com/clamstew/jods/pull/121)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/traps/set.ts:1-49 (nested computed assignment)`
- **Model:** `tla/ComputedEdgeCases.tla` | **Actions:** `ReplaceNestedWithComputed`, `DeleteX` | **Properties:** `NestedComputedReplaceFresh`
- **TLC Results:** `main_e857da1`: FAIL (gen=24, distinct=21); `fixed_pr121`: FAIL on DeleteX interaction (gen=140, distinct=88); `fixed_all`: PASS (gen=228, distinct=109)
- **Notes:** Modeled in ComputedEdgeCases.tla and reproduced in JS (BUG-120-3). TLC also revealed that even with PR #121's fix, a subsequent delete s.x (CE-13) leaves the nested computed stale until delete dirtying is added (fixed_all passes).

### ISSUE-84-SKIP: subscribe(fn, { skipInitialCall: true }) never tracks deps and never fires on proxy writes (CE-10)
- **Link:** https://github.com/clamstew/jods/issues/84
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/subscription.ts:51,95-106 (skipInitialCall branch)`
- **Model:** `tla/StoreCore.tla` | **Actions:** `SubscribeSkipInitial`, `ProxyWriteOutsideBatch`, `EndBatchNormal` | **Properties:** `LatestStateWhenIdle`
- **TLC Results:** `main_e857da1`: FAIL (gen=134, distinct=114)
- **Notes:** Modeled in StoreCore.tla and reproduced in CE-10. Batch commit still notifies it on main e857da1, while proxy writes and setState never do. **Retired on 7.0 (`aada4959f`):** `store.subscribe()` and `{ skipInitialCall: true }` were removed in 7.0; `CE-10` and `PBT-7` are retired in the 7.0 checkers.

### ISSUE-84-DOUBLE: First direct proxy write (and s.count++) notifies a key-tracking subscriber twice (PBT-2)
- **Link:** https://github.com/clamstew/jods/issues/84 (related: https://github.com/clamstew/jods/issues/105, https://github.com/clamstew/jods/pull/97, https://github.com/clamstew/jods/pull/107)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/subscription.ts:66-71 (trackingCallback __gen check skipped when gen === 0)`; `src/core/store/traps/set.ts:1-49 (signal write + notifySubscribersForProxySet)`
- **Model:** `tla/NestedAndNotify.tla` | **Actions:** `ProxyWriteCount` | **Properties:** `AtMostOneNotifyPerWrite`
- **TLC Results:** `main_e857da1`: FAIL (gen=2, distinct=2); `fixed`: PASS (gen=632, distinct=285)
- **Notes:** Explicitly models notification multiplicity (keyLastNotifies in {0,1,2}) which StoreCore.tla's set-based lastWaveNotified could not express. Note: fixed from PR #97 onward and in PR #107, NOT fixed in PR #94.

### ISSUE-105-BATCH-OVERNOTIFY: store.batch() notifies unrelated subscribers and empty batch notifies all subscribers (CE-6)
- **Link:** https://github.com/clamstew/jods/issues/105 (related: https://github.com/clamstew/jods/pull/97)
- **Status:** `open bug on main @ a8e0affb (low-severity); PR #97 merged; partially fixed (global subscribers still notified)` (real open bug) | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/batch.ts:87-114 (flushOuterBatchNotifications iterates all subscribers)`
- **Model:** `tla/StoreCore.tla` | **Actions:** `BeginBatch`, `EndBatchNormal` | **Properties:** `NoSpuriousEmptyBatchNotify`
- **TLC Results:** `main_e857da1`: FAIL (gen=1612, distinct=1329)
- **Notes:** Modeled in StoreCore.tla and reproduced in CE-6. PR #97 (merged in the #94-#101 stack) stopped notifying dependency-tracking subscribers for empty/no-op batches, but global subscribers are still notified at commit.

### FV-CE-1: Nested cross-store batch leaves inner store STORE_QUIET stuck true, dropping later ordinary writes
- **Link:** https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/batch.ts
- **Status:** `open` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/batch.ts:16-19,124-198 (global batchStack, STORE_QUIET restore)`
- **Model:** `tla/MultiStoreBatch.tla` | **Actions:** `StartBatch`, `EndBatch`, `WriteStore` | **Properties:** `NoStuckQuietFlag`
- **TLC Results:** `main_e857da1`: FAIL (gen=351, distinct=161)
- **Notes:** New bug found by TLC and reproduced in CE-1. Later ordinary writes to storeB are dropped, though a later storeB.batch() still notifies.

### FV-CE-2: Write to storeB inside storeA.batch() drops storeB subscriber notification
- **Link:** https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/batch.ts (related: https://github.com/clamstew/jods/pull/97)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/batch.ts:16-19,124-198 (global isBatchActive instead of per-store)`
- **Model:** `tla/MultiStoreBatch.tla` | **Actions:** `StartBatch`, `WriteStore`, `EndBatch` | **Properties:** `AllStoresNotifiedWhenIdle`
- **TLC Results:** `main_e857da1`: FAIL (gen=254, distinct=138)
- **Notes:** Found by TLC and reproduced in CE-2. Fixed in PR #97 via per-store isBatchingStore(sc).

### FV-CE-8: store.setState() inside store.batch() notifies immediately mid-batch and again at commit
- **Link:** https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/state.ts (related: https://github.com/clamstew/jods/pull/101)
- **Status:** `open bug on main @ a8e0affb; PR #101 merged; still reproduces` (real open bug) | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/state.ts (setState_impl notifies without checking batch)`
- **Model:** `tla/StoreCore.tla` | **Actions:** `BeginBatch`, `SetStateCall`, `EndBatchNormal` | **Properties:** `NoNotifyInsideBatch`
- **TLC Results:** `main_e857da1`: FAIL (gen=1964, distinct=1600)
- **Notes:** Found by TLC and reproduced in CE-8. Still an open bug on main: PR #101 merged, but `setState` inside `store.batch()` still notifies mid-batch (and again at commit).

### FV-CE-12: setState() after a nested write skips whole-store subscriber due to stale __gen
- **Link:** https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/state.ts (related: https://github.com/clamstew/jods/pull/94, https://github.com/clamstew/jods/pull/107)
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/state.ts (bumpStoreGen called after setState_impl notifies)`; `src/core/store/subscription.ts:66-71 (__gen dedupe)`
- **Model:** `tla/NestedAndNotify.tla` | **Actions:** `NestedWrite`, `SetStateCount` | **Properties:** `SetStateNotifiesAfterNestedWrite`
- **TLC Results:** `main_e857da1`: FAIL (gen=48, distinct=42); `fixed`: PASS (gen=632, distinct=285)
- **Notes:** New bug confirmed by independent-review-1 (no GitHub issue yet). Modeled in NestedAndNotify.tla; fixed in PR #94 and PR #107.

### FV-CE-13: delete s.x leaves dependent computed stale even after x is re-added
- **Link:** https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/traps/delete.ts
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/store/traps/delete.ts:1-35 (deletePropertyTrap does not mark dependent computeds dirty)`
- **Model:** `tla/ComputedEdgeCases.tla` | **Actions:** `ReadCDel`, `DeleteX` | **Properties:** `DeleteRefreshesComputed`
- **TLC Results:** `main_e857da1`: FAIL (gen=150, distinct=91); `fixed_pr121`: FAIL (gen=158, distinct=96); `fixed_all`: PASS (gen=228, distinct=109)
- **Notes:** New bug confirmed by independent-review-1 (no GitHub issue yet; present on the open PRs at e857da1 including #121; no longer reproduces on main from f4c60f9 onward). Modeled in ComputedEdgeCases.tla.

### ISSUE-105-ELEMENT-PAINT: JodsElement.connectedCallback() paints once per store (N paints) and keeps stale branch deps
- **Link:** https://github.com/clamstew/jods/issues/105 (related: https://github.com/clamstew/jods/pull/108)
- **Status:** `fixed_on_main` (PR #108 merged in 9cd55ec; on a8e0affb a two-store connect paints once) | **Coverage:** **covered**
- **Source (`a8e0affb`, `jods@3.0.0`):** `src/element/index.ts:187-223, 234-258 (connectedCallback, _paint)`
- **Model:** `tla/ElementBinding.tla` | **Actions:** `Connect`, `SwitchToHome`, `WriteDetail` | **Properties:** `SingleInitialPaint`, `NoStaleBranchPaints`
- **TLC Results:** `main_e857da1`: FAIL (SingleInitialPaint gen=2/2; NoStaleBranchPaints gen=10/10); `main_a2af28f` (historical): SingleInitialPaint FAIL (gen=2/2), NoStaleBranchPaints PASS (gen=11, distinct=11); `main` (= 7ba791bd): PASS (both, gen=11, distinct=11); `fixed_pr108`: PASS (gen=11, distinct=11)
- **Notes:** Modeled in ElementBinding.tla. TLC fails both invariants on main_e857da1. On historical main_a2af28f, SingleInitialPaint fails and NoStaleBranchPaints passes. On main (= 7ba791bd, after PR #108) and on fixed_pr108 both pass (withSubscriberBag + stale dep clearing). ElementBinding is a regression sketch: the mode switch records the observed outcome, it does not model the subscriber bag step by step.

### FV-CE-7: [Documented behavior / doc clarification, not a bug] Throwing store.batch() applies pre-throw writes and notifies subscribers
- **Link:** https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/docs/docs/batch.md
- **Status:** `documented_behavior_doc_clarification` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/batch.ts:185-198 (error path still flushes)`
- **Model:** `tla/StoreCore.tla` | **Actions:** `BeginBatch`, `EndBatchThrows` | **Properties:** `NoNotifyOnThrowingBatch`
- **TLC Results:** `main_e857da1`: FAIL (gen=1580, distinct=1313)
- **Notes:** Modeled in StoreCore.tla. Council ruling (2026-12-19): documented behavior / doc clarification, NOT a bug. `docs/docs/batch.md` explicitly says pre-throw writes apply; the docs just omit saying subscribers are notified. Suggested follow-up: a doc clarification in `docs/docs/batch.md`. Note: inner-batch throw clearing global batchStack is not yet modeled.

### FV-CE-5: [Fixed for subscriber snapshots in PR #199 / jods@3.1.0] Subscriber snapshot held raw computed function instead of evaluated value
- **Link:** https://github.com/clamstew/jods/pull/199 (related: https://github.com/clamstew/jods/issues/197)
- **Status:** `fixed_for_subscriber_snapshots` | **Coverage:** **partly_covered**
- **Source (`fc01b76f`):** `src/core/store/state.ts:54-101 (getState_impl, snapshotForSubscriber)`; `src/core/store/subscription.ts:43-72 (evaluatedWaveSnap)`
- **Model:** `tla/ComputedCore.tla` | **Actions:** `CommitBatch` | **Properties:** `BatchSnapshotFresh`
- **TLC Results:** `main_e857da1`: FAIL (gen=405, distinct=238); `main`: PASS (gen=2311, distinct=930)
- **Notes:** Fixed for subscriber snapshots in PR #199 (`8202c425`, `bf2bcfc5`, `bbb1f771`, `jods@3.1.0`): `snapshotForSubscriber` and `evaluatedWaveSnap` evaluate tracked top-level `computed()` keys on `subscribe`/`onUpdate`/`setState` snapshots and reuse the previous evaluated snapshot (`pe`) as `prev`, while `getState()` intentionally stays raw (and `json()` evaluates computeds). Core repro `CE-5` now prints `NOT_REPRO`; verified by `PBT-8` (PASS, 200/200 runs).

### FV-CE-14: [Not reproduced] Re-entrant write while busy guard is active
- **Link:** https://github.com/clamstew/jods/blob/e857da1c60b65a0c162b9392ff926ccb59dcca8e/src/core/store/subscription.ts
- **Status:** `not_reproduced` | **Coverage:** **partly_covered**
- **Source (`e857da1`):** `src/core/store/subscription.ts:59-86,162-171 (busy guard)`
- **Model:** `tla/StoreCore.tla` | **Actions:** `ReentrantWriteStart`, `ReentrantWriteFinish` | **Properties:** `LatestStateWhenIdle`
- **TLC Results:** `main_e857da1`: Model sketch only; JS repro NOT_REPRO
- **Notes:** Independent-review-1 confirmed the JS scenario does NOT reproduce (s1 sees a=2). StoreCore's two-action re-entrancy sketch does not accurately represent JS re-entrant delivery.

### PR-101-ARRAY-STALE-INDEX: Array mutators (shift/unshift/sort/reverse) leave stale index signals; setState stores raw proxies
- **Link:** https://github.com/clamstew/jods/pull/121 (related: https://github.com/clamstew/jods/pull/101)
- **Status:** `fixed_on_main` | **Coverage:** **partly_covered**
- **Source (`e857da1`):** `src/core/store/traps/get.ts:1-88 (array mutators)`; `src/core/store/state.ts (setState_impl)`
- **Model:** `tla/ComputedEdgeCases.tla` | **Actions:** `ArrayPush` | **Properties:** `ArrayLengthComputedFresh`
- **TLC Results:** `main_e857da1`: Length part covered; per-index signal staleness & proxy unwrapping not yet modeled
- **Notes:** Array .length staleness is covered in ComputedEdgeCases.tla, but per-index signal invalidation after shift/unshift/sort/reverse and setState proxy unwrapping are not yet modeled.

### PR-94-SUBSCRIBER-THROW-SNAP: Writes inside subscribers & throwing subscribers during COW snapshot delivery could leave STORE_SNAP stuck
- **Link:** https://github.com/clamstew/jods/pull/94
- **Status:** `fixed_on_main` | **Coverage:** **partly_covered**
- **Source (`e857da1`):** `src/core/store/subscription.ts (notifySubscribersForProxySet / COW snapshot delivery)`
- **Model:** `tla/StoreCore.tla` | **Actions:** `SubscribeThrows`, `ReentrantWriteStart` | **Properties:** `CleanFlagsWhenIdle`
- **TLC Results:** `main_e857da1`: Initial subscribe throw covered; COW STORE_SNAP throw during notify not modeled
- **Notes:** Initial subscribe throws are modeled in StoreCore and DynamicDeps, but PR #94's copy-on-write STORE_SNAP / pb lifecycle during throwing notifications is not yet modeled.

### ISSUE-116: jods/history throttleMs option is stored but unused
- **Link:** https://github.com/clamstew/jods/issues/116 (related: https://github.com/clamstew/jods/issues/105)
- **Status:** `fixed_on_main` (PR #116 / `7a25a6c0`, `jods@2.4.0`) | **Coverage:** **covered**
- **Source (`81a06e9c`):** `src/history/core.ts:36-42, 105-148, 245, 342, 358, 390, 414`
- **Model:** `tla/HistoryCore.tla` | **Actions:** `Write`, `Tick`, `Travel`, `Back`, `Forward`, `Clear`, `Destroy` | **Property:** `ThrottleCoalescesWrites`
- **TLC Results:** `v610_throttle100`: PASS (gen=53512, distinct=10669); `v600_throttle100`: PASS (gen=53512, distinct=10672); `pr650a_throttle100`: PASS (gen=53692, distinct=10795). Earlier record, before the 6.0 re-model: `main_25abae0f_throttle100` (pre-#116): FAIL (gen=2, distinct=2); `main_throttle100` (`81a06e9c`): PASS; `fixed_throttle100`: PASS.
- **Notes:** Fixed in PR #116 (`7a25a6c0`, `jods@2.4.0`). `throttleMs > 0` now coalesces rapid writes into a trailing snapshot when the window elapses, flushes before `travelTo`/`back`/`forward`/`clear`, and cancels on `destroy`. Trace validated by `H10` and `H14`, property-tested by `PBT-H7`.

### PR-46-HISTORY-COMPUTED: jods/history time-travel restore lost or misapplied computed definitions
- **Link:** https://github.com/clamstew/jods/pull/46
- **Status:** `fixed_on_main` | **Coverage:** **covered**
- **Source (`e857da1`):** `src/core/history/core.ts:221-265 (re-applying computed definitions on history travel)`
- **Notes:** Runtime state-machine bug in jods/history (time-travel + computed re-attachment); modeled in `tla/HistoryCore.tla` (registry lookup and restoreComputedProperties); related findings HIST-2..HIST-7 still reproduce on a2af28f; HIST-9 is fixed on a2af28f.

### PR-100-MOVED-SUBTREE: Cached nested child proxy retained stale objectToPath after array move or shared reassignment (s.b = s.a)
- **Link:** https://github.com/clamstew/jods/pull/100
- **Status:** `fixed_on_main` | **Coverage:** **uncovered**
- **Source (`e857da1`):** `src/core/store/traps/get.ts (nested proxy cache / objectToPath)`
- **Notes:** Object-graph aliasing and child-proxy cache path invalidation (introduced and fixed during PR #100 review) is not yet modeled.

### PR-97-SETTABLE-COMPUTED-REPLACE: Replacing a settable computed inside store.batch() could desync signal and target
- **Link:** https://github.com/clamstew/jods/pull/97
- **Status:** `fixed_on_main` | **Coverage:** **uncovered**
- **Source (`e857da1`):** `src/core/batch.ts (settable computed changes Map)`; `src/core/store/traps/set.ts:1-49,108 (settable computed write)`
- **Notes:** Settable computeds (computed({ get, set })) are not yet modeled in ComputedCore.tla or ComputedEdgeCases.tla.

### ISSUE-124: GitHub installs ship without dist/ (jods and jods/element unresolvable)
- **Link:** https://github.com/clamstew/jods/issues/124 (related: https://github.com/clamstew/jods/pull/125)
- **Status:** `fixed_on_main` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `package.json (files, prepublishOnly, prepare)`
- **Notes:** Packaging and git-install build lifecycle issue, not a runtime state-machine property. Verified by check:github-install in PR #125.

### ISSUE-118: dist/*.d.ts extensionless relative imports break TypeScript moduleResolution node16/nodenext
- **Link:** https://github.com/clamstew/jods/issues/118
- **Status:** `fixed_on_main (PR #118 / jods@2.4.0)` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `vite.config.ts (vite-plugin-dts)`; `dist/*.d.ts`
- **Notes:** TypeScript declaration emit / module resolution issue, outside what TLA+ runtime models check.

### ISSUE-105-HISTORY-ACTIVE: jods/history defaulted active to false in production builds due to NODE_ENV replacement
- **Link:** https://github.com/clamstew/jods/issues/105 (related: https://github.com/clamstew/jods/pull/106)
- **Status:** `fixed_on_main` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `src/core/history/core.ts:39 (this.active = options.active ?? true)`
- **Notes:** Build-time constant-folding of process.env.NODE_ENV into false in Vite production output, not a state-machine concurrency/interleaving bug. Verified by runtime dist/ test in PR #106.

### ISSUE-105-TYPES-COMPUTED: TypeScript rejects assigning computed() onto typed Store<T> properties across entry points
- **Link:** https://github.com/clamstew/jods/issues/105 (related: https://github.com/clamstew/jods/pull/109)
- **Status:** `fixed_on_main` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `src/types.ts`; `src/index.ts`; `src/react.ts`; `src/preact.ts`
- **Notes:** Static TypeScript type-system assignability across package entry points; checked by tsc / type tests, not TLA+.

### PR-42-44-45-TYPINGS: Broken import paths in React/Preact/Remix TypeScript definitions (v1.1.1-v1.1.4)
- **Link:** https://github.com/clamstew/jods/pull/42 (related: https://github.com/clamstew/jods/pull/44, https://github.com/clamstew/jods/pull/45)
- **Status:** `fixed_on_main` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `vite.config.ts`; `src/react.ts`; `src/preact.ts`; `src/remix.ts`
- **Notes:** Build-time TypeScript declaration path resolution.

### PR-49-PROCESS-ENV: Published dist/ referenced process.env, throwing process is not defined in browsers
- **Link:** https://github.com/clamstew/jods/pull/49
- **Status:** `fixed_on_main` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `vite.config.ts`; `src/utils/debug.ts`
- **Notes:** Bundler environment-variable replacement for browser compatibility.

### PR-48-62-75-DEBUG-LOGS: Leftover console.log calls in store()/computed() and debug string leaks in production bundles
- **Link:** https://github.com/clamstew/jods/pull/48 (related: https://github.com/clamstew/jods/pull/62, https://github.com/clamstew/jods/pull/75, https://github.com/clamstew/jods/issues/73)
- **Status:** `fixed_on_main` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `src/core/store/state.ts`; `src/core/computed.ts`; `vite.strip-debug.js`; `scripts/check-debug-stripped.mjs`
- **Notes:** Production bundle AST stripping and console logging hygiene.

### ISSUE-25: Missing dev-only runtime warnings for non-JSON-serializable values in store()/defineStore()
- **Link:** https://github.com/clamstew/jods/issues/25 (related: https://github.com/clamstew/jods/pull/58)
- **Status:** `fixed_on_main` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `src/core/store/core.ts (dev serializability check)`
- **Notes:** Development-only console.warn diagnostic check for JS runtime types (Date/Map/Set/Symbol/BigInt/functions).

### ISSUE-105-DOCS: Documentation drift (history API, broken links, hydration #418, sidebar nav)
- **Link:** https://github.com/clamstew/jods/issues/105 (related: https://github.com/clamstew/jods/pull/110)
- **Status:** `fixed_on_main` | **Coverage:** **outside_formal_modeling**
- **Source (`e857da1`):** `docs/`
- **Notes:** Documentation site content and Docusaurus build.

### FV-500-1: Throwing batch(A, fn) after beginBatch(B) leaves store B permanently leaked on G.batches
- **Link:** https://github.com/clamstew/jods/pull/530#issuecomment-8070531553 (related: https://github.com/clamstew/jods/pull/530, https://github.com/clamstew/jods/pull/550, https://github.com/clamstew/jods/pull/559, https://github.com/clamstew/jods/pull/560)
- **Status:** `fixed_on_main` (fixed in PR #559 `90da6a290`; verified NOT_REPRO on `e434023bb` / `jods@6.0.0`) | **Coverage:** **covered**
- **Source (`de73658a3`, `jods@6.3.0`):** `src/batch/index.ts:31-48 (finally unwinds while (batches.length > at) close() on lines 39-40)`; `src/core/store/engine.ts:91-101, 334-356 (G.batches, open/deliver/close)`
- **Model:** `tla/MultiStoreBatch.tla` | **Actions:** `StartBatch`, `WriteStore`, `ThrowOuterBatch` | **Properties:** `NoLeakedCrossStoreBatch`
- **TLC Results:** `main`: PASS (gen=375, distinct=156); `fixed`: PASS (gen=375, distinct=156); `main_7c170c46`: FAIL (gen=149, distinct=87)
- **Notes:** Found during the PR #530 audit and open in `jods@5.0.0`/`5.0.1`; fixed in PR #559 (`90da6a290`, shipped in `jods@5.0.2`). Verified fixed by trace `M5`, `repro-bugs.mjs` (`FV-500-1` NOT_REPRO), and `PBT-17` (200/200 pass). Model boundary: assumes subscriber callbacks run by `close()` during unwind do not themselves throw.

### FV-500-PEEK: peek() conflated thrown vs returned identical primitives from computed()
- **Link:** https://github.com/clamstew/jods/pull/530#issuecomment-8070531553 (related: https://github.com/clamstew/jods/pull/530)
- **Status:** `fixed_on_main` (fixed before PR #530 merged; verified NOT_REPRO on `de73658a3` / `jods@6.3.0`) | **Coverage:** **partly_covered**
- **Source (`de73658a3`, `jods@6.3.0`):** `src/core/store/engine.ts:176-182 (peek returns n.h || e), 625 (c.h = {})`
- **Model:** `tla/ComputedCore.tla` + `PBT-16` (200/200) + `repro-bugs.mjs` (`FV-500-PEEK`)
- **Notes:** Reported during the PR #530 audit on `9dbcbddb7` and fixed before #530 merged into `jods@5.0.0`.

### ISSUE-649 (HIST-3): Redo or forward travelTo() across delete s.computed resurrects the deleted computed in jods@6.0.0
- **Link:** https://github.com/clamstew/jods/issues/649
- **Introduced by:** PR #639 (`jods@6.0.0`, `e434023bb`)
- **Fix:** [PR #650](https://github.com/clamstew/jods/pull/650) (`7ffe91858`, merged in `jods@6.1.0` @ `68e2f9654`)
- **Related findings:** `HIST-3`
- **Status:** `fixed_on_main` (fixed in PR #650 / `jods@6.1.0`; verified NOT_REPRO on `de73658a3`) | **Coverage:** **covered**
- **Source (`de73658a3`, `jods@6.3.0`):** `src/history/core.ts:6 (Step gone keys), 13 (stays), 20 (differ), 31 (shows), 101 (Object.keys(was)), 149 (seen ||= shows), 154 (had[1]=copy(o)), 158 (back || k in was || !had[2]?.includes(k))`
- **TLA+ model:** `tla/HistoryCore.tla` (`AssignComputed`, `End`, `DeleteComputed`, `Undo`, `Redo`, `Travel`)
- **TLC results:**
  - `v610` (default release mode, `de73658a3`, PR #650): all 7 invariants **PASS** (gen=40719, distinct=8012, depth=6; throttled gen=53512, distinct=10669, depth=6; inactive gen=12358, distinct=1525).
  - `v600` (historical `e434023bb`): `DeletedComputedNotResurrected` **FAIL** (gen=32833, distinct=6807; 5-step CE: `AssignComputed(2) -> End -> DeleteComputed -> Undo -> Redo`), `AddedFunctionSurvivesTravel` **PASS**.
  - `pr650a` (historical PR #650 `715b4427`): `DeletedComputedNotResurrected` **PASS**, `AddedFunctionSurvivesTravel` **FAIL** (gen=9641, distinct=2470; 4-step CE: `Write(0) -> Undo -> AssignComputed(2) -> Redo` drops the newly added computed).
- **Notes:** Verified FIXED in JS by `repro-history.mjs` (`HIST-3` NOT_REPRO and inverse control `HIST-3b` NOT_REPRO on `de73658a3`). Trace `H8` in `trace-validator.mjs` is admitted against `v610`, confirming `travelTo(2)` lands on index 2 with the deleted computed staying deleted.
