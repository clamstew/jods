# formal/protocols

TLA+ models of the parts of jods where the order of events is not under the
library's control: two peers and a network (`jods/sync`), timers and async
storage (`jods/persist`), and the reactive core that is being designed.

It is separate from the older suite in `formal/tla`, and built to answer the
two criticisms of that suite:

- **A model here cannot drift from the code without CI failing.** For every
  model, TLC writes out its whole state graph for a few small configurations,
  and a replay script drives the real build through every transition of that
  graph, comparing the observable state after each step. Change the code and
  the replay fails until the model is changed too.
- **No model restates an outcome.** A switch in a model is a rule of the
  mechanism ("the baseline is reset after a remote patch"), never a result
  ("the peers diverge"). The results are found by TLC. Every property that
  holds is also shown to fail when one rule is broken, and every
  counterexample is reproduced against the real build.

Nothing is pinned to a commit and there are no line references to maintain.

> **7.0 retirement note:** `jods/persist` and `jods/persist/local` were removed on 7.0 in favor of `jods/live`. Their build-level checkers (`replay-persist.mjs`, `replay-persist-sync.mjs`, `replay-versions.mjs`, `random-tabs.mjs`, and the `persist-*` cases in `repro.mjs`) are retired on this branch and still run on `main` for 6.x. For 7.0 `jods/live` verification, see [`formal/live/`](../live/README.md) and `experiments/seven/random/tabs.mjs`. Pure TLC checks of the 6.x TLA+ specs in `run.mjs` still run because they do not import the build.

## Run

Needs Java 11+, `tla2tools.jar` (v1.7.4, SHA-256
`936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88`) at
`formal/tools/tla2tools.jar` or in `TLA2TOOLS_JAR`, and a build in `dist/`
(or `JODS_DIST=/path/to/dist`).

```bash
node formal/protocols/checkers/all.mjs              # every check
node formal/protocols/checkers/all.mjs --self-test  # what CI runs: each replay must also catch a wrong model
node formal/protocols/checkers/run.mjs Persist      # TLC only, rows matching "Persist"
node formal/protocols/checkers/repro.mjs sync-5     # one JS reproduction
node formal/protocols/checkers/tlc-parser.test.mjs  # TLC output parser test (also runs first in all.mjs)
```

Every script exits 1 on anything unexpected. A TLC error is reported as an
error, never as a counterexample. TLC uses 2 workers (`TLC_WORKERS`) and a
fresh temp directory per run.

## What is here

| File | What it is |
|---|---|
| `SyncPeers.tla` | `sync()` between 2 or 3 peers: throttle timer, `batchUpdates`, echo suppression, loss on a closed socket, reordering, protected paths |
| `SyncList.tla` | `sync()` on an array: index-based diffs under concurrent edits |
| `PersistTabs.tla` | `persist()` for 1 or 2 tabs: sync or async storage, debounce, hydration, `stop()`, `clearPersisted()`, unload. With `PerKeyMerge` it is `jods/persist/local`: tabs that take each other's keys |
| `PersistVersions.tla` | `jods/persist/local` with `version`: an old tab stays open while tabs with a newer version of the app come and go |
| `PersistSync.tla` | persist and `sync()` on the same store, in two tabs and on another device |
| `LazyCore.tla` | A spec, written before the code, of a core with per-path dependencies, version counters and lazy recomputation |
| `checkers/today.mjs` | The rules of the code as it is today, used by every checker |
| `checkers/run.mjs` | The table of properties: model, configuration, property, expected result. Runs TLC on each row |
| `checkers/repro.mjs` | A JS reproduction, against the build, of every counterexample |
| `checkers/replay-*.mjs` | Model-to-code conformance (see below) |
| `checkers/every-order.mjs` | Not a model: runs the real `sync()` through every order in which one side deletes an item and the other one edits it, also with a server between them (#373) |
| `checkers/random-stream.mjs` | Not a model: a seeded random test of `jods/stream`, as the example of what is cheaper to test than to model |
| `checkers/graph.mjs`, `tlc.mjs` | TLC driver, state-graph reader, edge-cover planner |

## Reading a result

`run.mjs` prints one line per row. The row kinds:

- `holds`: true of the code today.
- `bug`: false of the code today; `repro.mjs` shows it on the build.
- `limit`: false by design (for example, two peers writing the same key).
  Reproduced the same way, so the documentation can say so with a test.
- `repair`: true once one rule changes. This is the proposed fix, checked
  before anyone writes it.
- `can-fail`: one rule broken on purpose; the property must fail.

## `jods/persist/local`

`PersistTabs.tla` has two sets of steps. `PerKeyMerge` picks one: off is
`jods/persist`, on is `jods/persist/local`, where a tab takes the keys that
only another tab changed. The rows `M1` to `M8x` say, for two tabs:

- Different keys: no write is lost (`M1`). Without the merge one is (`M1x`,
  and `P8` for `jods/persist`).
- The same key: the last save wins, and both tabs show it in the end (`M2`).
- `localStorage` has no lock. If a tab saves between the read and the write
  of another tab's save, its change is lost (`M3`, a limit), but both tabs
  still show the same (`M4`, and `M4x` where they do not). `Locked` turns this off for the other rows.
- A subscriber in each tab may write its own value on every change, as with
  `updatedAt = Date.now()`. The tabs do not answer each other (`M5`): a tab
  only saves after something else was written in it. This is only about a
  subscriber that writes at once. One that writes later, for example from a
  timer, makes a change like any other.

- A page that is hidden or closes saves early, so saves come in any order
  (`M6`, `M7`).
- A key can be deleted: every tab that saw it stored deletes it too (`M8`,
  and `M8x` for a tab that forgets that it saw the key).

The model has numbers under two keys. On 6.x, `random-tabs.mjs` (retired in 7.0 when `jods/persist` was removed) covered what it leaves
out, on the build: lists and nested objects, three tabs, an item whose keys get
another order, ids that every tab counts itself, `debounceMs: 0`, a tab that
stops and starts again, and a storage that is cleared, cut off or holds
something else. After a random program, every tab must equal a plain object
after the same steps. Where two tabs change the same place, all tabs must be
equal, and no item may be doubled or made out of two. It is a sample, so the
model stays the check for every order of few steps. Its output lists as `known`
what is so on purpose (a deleted key stays in a tab that never saw it stored)
or not repaired (a lost change next to an item whose keys got another order).

**A green run does not mean that nothing is lost.** When two tabs change the same
place before both have saved, one change is lost, also when both add an item to
one list. The first `known` line counts the programs where the result is not what
one tab would have. Two saves at the same moment can lose a change in any place.
The script does not try that, because each save runs whole.
`--self-test` builds `local.ts` with one mistake at a time, and each one must be
found.

## An old and a new version of an app

`PersistVersions.tla`: what a tab with another `version` saved is backed up
before it is replaced (`V1`; until 4.5.0 it was not, `V1x`). Before #662, only
the first backup was kept, so a later saved value was lost (`persist-8`, which still
reproduces on jods@6.1.0). `persist-8` is fixed in `jods@6.2.0` by [#662](https://github.com/clamstew/jods/pull/662)
(fix for [#317](https://github.com/clamstew/jods/issues/317)):
the first backup stays in `<key>.backup`, and the latest different one goes to
`<key>.backup2`. The checker now expects `persist-8` to report `NOT REPRODUCED`.
A later backup replaces `<key>.backup2`, so when both tabs keep saving, saved
edits can still be gone (`V2`, a limit). `PersistVersions.tla` and its replay
track only the first backup, not `<key>.backup2`. Data that `validate` rejects
takes the same way through `save()`, so it has no model of its own.

"The old tab stops saving" was tried instead. In 3,000 random runs it lost more
edits for good than the backup (8,517 against 5,544 of 25,185), all of them
typed in the old tab, without a sign.

## persist and sync on one store

`PersistSync.tla`: with `jods/persist/local` and `jods/sync` on the same store,
a value used to reach the other tab through `localStorage` and through the
server, and one could overtake the other. The fix (`TakeFromTabs: false`, #430):
while `sync()` is active, `persist/local` does not apply storage events from
other tabs. The server alone carries cross-tab changes; storage still saves.

- With that rule, two tabs keep the last write and settle (`B2`, `B3`).
- Taking from other tabs again while synced fails both (`B2x`, `B3x`).
- Not sending what came from storage ends the loop (`B4`) but can still lose
  the last write (`B4x`); that alone is not the fix.
- `jods/persist`, which never takes values from another tab, has neither
  problem (`B5`, `B6`): the server already brings every change to each tab.

## Conformance replay

`replay-sync.mjs` and `replay-list.mjs` (along with the retired 6.x persist replays `replay-persist.mjs`,
`replay-versions.mjs`, and `replay-persist-sync.mjs`) used fake
timers, a fake transport or storage, and real stores with `sync()`
and (on 6.x) `persist()` from `jods/persist` and `jods/persist/local`. For each configuration they take every transition of the
model's state graph at least once and compare, after every step:

- sync: every peer's store, which throttle and batch timers are pending,
  socket state, and the diffs in flight;
- persist: the stored snapshot, every tab's store, which debounce timers are
  armed and in which order, and the async writes in flight;
- persist/local: the same without async writes, and which tabs have a
  `storage` event on its way.

`checkers/today.mjs` holds the rules that describe the code as it is. When
the code changes:

1. Change the rule in `today.mjs`. The replays fail until it matches the build,
   and `--self-test` turns each rule around to show that the replay notices.
   A rule that no longer matters because of another one goes out of the
   self-test list; the run prints `MISSED` for it.
2. In `run.mjs`, change the row from `bug` to `holds`, and add a `can-fail`
   row with the old rule.
3. Delete the reproduction in `repro.mjs`.

To check a fix before changing anything, override the rules for one run (historical 6.x example; `replay-persist.mjs` was retired in 7.0):

```bash
JODS_MODEL='{"SaveOnSubscribe":false}' node formal/protocols/checkers/replay-persist.mjs
```

`replay-core.mjs` does the same for `LazyCore.tla` against
`@preact/signals-core`, comparing which effects ran, in which order, with
which values, and which computed functions were evaluated. Another core
plugs in with an adapter module:

```js
// engine.mjs
import { store, computed, subscribe, batch, untracked } from "./core.mjs";
export default {
  signal: (v) => { const s = store({ v }); return { get: () => s.v, peek: () => untracked(() => s.v), set: (x) => { s.v = x; } }; },
  computed: (fn) => { const c = computed(fn); return { get: () => c(), peek: () => untracked(() => c()) }; },
  effect: (fn) => subscribe(fn),   // returns dispose
  batch: (fn) => batch(fn),
};
```

```bash
node formal/protocols/checkers/replay-core.mjs --engine ./engine.mjs --order fifo --ignore-evals
```

`--order fifo` is for a core that runs effects in subscription order;
`--ignore-evals` compares only what effects and callers saw, for a core whose
caching policy differs from Preact's.

## What the models leave out

- Values are small integers; states are flat (`x`, `y`, and one nested object
  `u` with two keys) or one array. Deletes of object keys in `sync()` (see `every-order.mjs`), nested arrays,
  `computed()` keys in synced state, `mapToPatch` and the other callbacks are
  not modelled. Neither are `receiveOnly` and a change of the socket object.
- For `jods/persist/local`: nested values, `include` and
  `exclude`, `debounceMs: 0`, clearing the storage, `pagehide` and
  `pageshow`, and that a tab skips a value it has already seen. On 6.x, the tests in
  `src/__tests__/persist` and `random-tabs.mjs` (both retired in 7.0 when `jods/persist` was removed) covered them. The replay runs
  each save whole, because one process cannot stop a save halfway; for that,
  see `persist-7` in `repro.mjs`.
- `PersistSync` has one key, and a socket that never closes. `PersistVersions`
  has one tab of each version, and leaves out `storage` events: a save reads the
  storage again anyway.
- Time is order only. `PersistTabs` keeps debounce timers in arming order
  (same `debounceMs` everywhere); `SyncPeers` lets any pending timer fire.
- Bounds are small (2 or 3 writes, 5 core calls). A bug that needs more steps
  than that is not found.
- The replay compares what can be observed from outside. Two builds that
  differ only in internal state the harness cannot see are not told apart
  until that state shows.
- `LazyCore` fixes one dependency graph with three effects. It does not cover
  errors thrown by effects, cycles, or effects created inside effects.
