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

## Run

Needs Java 11+, `tla2tools.jar` (v1.8.0, SHA-256
`b6cd3c359d6b9f5ee8af6699fb8e0e87606cbbff644954fbe79fd8f4b68da6f7`) at
`formal/tools/tla2tools.jar` or in `TLA2TOOLS_JAR`, and a build in `dist/`
(or `JODS_DIST=/path/to/dist`).

```bash
node formal/protocols/checkers/all.mjs              # every check
node formal/protocols/checkers/all.mjs --self-test  # what CI runs: each replay must also catch a wrong model
node formal/protocols/checkers/run.mjs Persist      # TLC only, rows matching "Persist"
node formal/protocols/checkers/repro.mjs sync-5     # one JS reproduction
```

Every script exits 1 on anything unexpected. A TLC error is reported as an
error, never as a counterexample. TLC uses 2 workers (`TLC_WORKERS`) and a
fresh temp directory per run.

## What is here

| File | What it is |
|---|---|
| `SyncPeers.tla` | `sync()` between 2 or 3 peers: throttle timer, `batchUpdates`, echo suppression, loss on a closed socket, reordering, protected paths |
| `SyncList.tla` | `sync()` on an array: index-based diffs under concurrent edits |
| `PersistTabs.tla` | `persist()` for 1 or 2 tabs: sync or async storage, debounce, hydration, `stop()`, `clearPersisted()`, unload |
| `LazyCore.tla` | A spec, written before the code, of a core with per-path dependencies, version counters and lazy recomputation |
| `checkers/today.mjs` | The rules of the code as it is today, used by every checker |
| `checkers/run.mjs` | The table of properties: model, configuration, property, expected result. Runs TLC on each row |
| `checkers/repro.mjs` | A JS reproduction, against the build, of every counterexample |
| `checkers/replay-*.mjs` | Model-to-code conformance (see below) |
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

## Conformance replay

`replay-sync.mjs`, `replay-list.mjs` and `replay-persist.mjs` use fake
timers, a fake transport or storage, and real stores with the real `sync()`
and `persist()`. For each configuration they take every transition of the
model's state graph at least once and compare, after every step:

- sync: every peer's store, which throttle and batch timers are pending,
  socket state, and the diffs in flight;
- persist: the stored snapshot, every tab's store, which debounce timers are
  armed and in which order, and the async writes in flight.

`checkers/today.mjs` holds the rules that describe the code as it is. When
the code changes:

1. Change the rule in `today.mjs`. The replays fail until it matches the build,
   and `--self-test` turns each rule around to show that the replay notices.
   A rule that no longer matters because of another one goes out of the
   self-test list; the run prints `MISSED` for it.
2. In `run.mjs`, change the row from `bug` to `holds`, and add a `can-fail`
   row with the old rule.
3. Delete the reproduction in `repro.mjs`.

To check a fix before changing anything, override the rules for one run:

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
  `u` with two keys) or one array. Deletes of object keys, nested arrays,
  `computed()` keys in synced state, `mapToPatch` and the other callbacks are
  not modelled. Neither are `receiveOnly` and a change of the socket object.
- Time is order only. `PersistTabs` keeps debounce timers in arming order
  (same `debounceMs` everywhere); `SyncPeers` lets any pending timer fire.
- Bounds are small (2 or 3 writes, 5 core calls). A bug that needs more steps
  than that is not found.
- The replay compares what can be observed from outside. Two builds that
  differ only in internal state the harness cannot see are not told apart
  until that state shows.
- `LazyCore` fixes one dependency graph with three effects. It does not cover
  errors thrown by effects, cycles, or effects created inside effects.
