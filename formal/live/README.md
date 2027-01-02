# formal/live

> **Model scope at 7.0.0 (`795fe5753`):** All source links and line numbers below are pinned to `jods@7.0.0` (`795fe5753`). The TLA+ abstraction still models the post-#740/#741/#742/#752 core protocol and simplifies four later retention refinements in `src/live`: pre-`hi` refusal retention (`eb6c33c37`), restoring confirmed server values from `r.u` while filtering refused ops first (`7f212f3aa`, `e982c7990`), and gating pending-write retention on active sync connections `r.k` (`c870fd0d6`).

A bounded TLA+ model of the `jods/live` sync protocol. The source references below are pinned to [795fe5753f573a3cdbe03db1802c6c3251fc431d](https://github.com/clamstew/jods/tree/795fe5753f573a3cdbe03db1802c6c3251fc431d) (`jods@7.0.0`, tag `v7.0.0`; includes the fixes for #740, #741, #742, #752, and later retention refinements). Unlike the models in [`formal/protocols`](../protocols/README.md), this model is not replayed automatically against the build, so update it and its references when the source changes.

## What the model abstracts

Two browser tabs, A and B, share a store with two flat keys, `k1` and `secret`. Tab A runs `persist()` and `sync()` and is the only tab connected to one server. Tab B runs `persist()` only, so its writes reach the server through tab A. Each write is a last-writer-wins operation with a timestamp, an author and a value. The higher timestamp wins, and tab B wins ties.

In `LiveProtocol.tla`, the server accepts `k1` if the write is later than its current value, and refuses every write to `secret`. When `VALUE_REFUSALS = TRUE`, the server also refuses writes to `k1` whose value is greater than 1 ([`src/live/serve.ts:93-105`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/serve.ts#L93-L105)). Each write's value equals its timestamp, so on `k1` a write at timestamp 1 is allowed and a write at timestamp 2 (or 3) is refused. Setting `ALLOW_SECRET = FALSE` restricts writes to `k1` so deeper bounds (`MAX_TS = 3, MAX_DISK = 6`) stay fast while still exercising both allowed and refused writes. `LiveProtocolNoRefusal.tla` is a separate copy in which the server allows writes to both keys, with `Len(disk) < 4`. Keep changes to the shared protocol in sync between the two files.

| Mode | Behavior |
|---|---|
| `fixed` | The 7.0.0 implementation at `795fe5753` (#740, #741, #742, #752). Tabs propagate exact refused ops in `out` (`r.x`), do not raise `r.n` (`done`) on refusal, keep another tab's overwritten pending write in `wait` and a tab's own overwritten pending write in `kept`, restore them on refusal, and resend remaining `wait` ops to the server. |
| `v700` | Historical pre-fix behavior (`3ffd2113e`). Tabs do not send refusal decisions to other tabs, and a refusal raises `r.done` and drops superseded pending writes. Kept as regression checks on the model. |
| `fixed-attempt` | Historical pre-fix partial attempt. Tabs send the set of refused writes and peers remove them from values and waiting sets, without keeping overwritten pending writes. Kept as regression checks on the model. |

The WebSocket between tab A and the server is modeled as two FIFO queues. Cross-tab messages are an append-only log representing `localStorage`. Each tab reads any message it has not yet seen, so cross-tab delivery can be out of order.

## Mapping to the source

| Model action | What it does | Source |
|---|---|---|
| `Init` | Both tabs and the server start empty, with tab A already connected. | [`src/live/index.ts:45-59`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/index.ts#L45-L59); [`src/live/serve.ts:20-43`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/serve.ts#L20-L43) |
| `Later`, ordering | Compares timestamps and authors. | [`src/live/changes.ts:27`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L27); [`src/live/changes.ts:36-38`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L36-L38) |
| `TabWrite` | Local write updates value, moves a replaced same-tab pending write to `kept` while keeping another tab's pending write in `wait`, posts to `localStorage`, and sends to server if tab A is connected. | [`src/live/changes.ts:232`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L232); [`src/live/changes.ts:375-406`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L375-L406); [`src/live/changes.ts:458-470`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L458-L470); [`src/live/equal.ts:11-26`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/equal.ts#L11-L26); [`src/live/page.ts:16-25`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/page.ts#L16-L25) |
| `ServerRecv` | Handles `hi` or `ops`: checks `canWrite`, applies accepted writes, saves to server file, puts any op not matching the final key value in `no`, and returns `ok`, `no` and current values for rejected keys. | [`src/live/serve.ts:93-150`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/serve.ts#L93-L150) |
| `ServerCrashRestart` | Server restarts from its persisted file with a new start epoch and drops the connection. | [`src/live/file.ts:13-27`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/file.ts#L13-L27); [`src/live/serve.ts:20-43`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/serve.ts#L20-L43) |
| `TabAReconnect` | Tab A opens a new connection and sends `hi`. | [`src/live/page.ts:26-40`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/page.ts#L26-L40) |
| `TabARecvServer` | Applies server reply, records `no` in `r.x` without raising `r.n`, restores `kept` and `wait` ops on refusal, prunes entries superseded by confirmed values, posts to `localStorage` with `out`, and resends remaining `wait` ops on `hi` or refusal. | [`src/live/page.ts:41-72`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/page.ts#L41-L72); [`src/live/changes.ts:615-678`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L615-L678); [`src/live/equal.ts:11-26`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/equal.ts#L11-L26) |
| `TabRecvDisk` | Reads an unseen `localStorage` message: drops `m.out` and restores `kept`/`wait` via `take`, applies `m.sure` and prunes confirmed-superseded entries, applies `m.ops` while keeping pending losers in `wait` and moving same-tab replaced pending ops to `kept`, and forwards fresh pending ops to server from tab A. | [`src/live/equal.ts:27-58`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/equal.ts#L27-L58); [`src/live/changes.ts:375-379`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L375-L379); [`src/live/changes.ts:615-678`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L615-L678) |

## Invariants

All invariants except `ConfirmedNeverLost` are checked in quiescent states: tab A is connected, both WebSocket queues are empty, and both tabs have read every message in `localStorage`.

- `RefusedGoneEverywhere`: neither tab holds a value for `secret`.
- `TabsConvergeWithServer`: both tabs have the same values as the server on every key.
- `ConfirmedNeverLost`: every write confirmed to a client is still on the server or superseded by a later write, in every state (including after a crash and restart).
- `AllowedWritesSettled`: no tab is still waiting to send a write to the allowed key `k1`.
- `AllWritesSettled` (safety invariant): no tab is still waiting to send any write.
- `AllowedWriteNeverLost`: every allowed write is on the server and in both tabs, unless a later allowed write to the same key superseded it.
- `ConcurrentAllowedWriteNeverLost`: no allowed write is missing from the server when another tab wrote a later, refused value to the same key and no later allowed write superseded it.
- `NoQuiescentTs3WithThreeWrites`: reachability sanity check for `fixed-ts3`, expected to be violated so TLC proves a quiescent state with at least 3 writes and a `ts = 3` write is actually reached.

## How to run

Requires Java and `tla2tools.jar` (TLC). By default the runner looks for `formal/tools/tla2tools.jar`; set `TLA2TOOLS_JAR` to override. Set `TLC_WORKERS` to change the worker count (default `2`).

```sh
node formal/live/run.mjs             # run every configuration
node formal/live/run.mjs fixed       # run one configuration by id
node formal/live/run.mjs --trace     # also print counterexample traces
node formal/live/run.mjs --keep      # keep temporary TLC logs
```

The runner uses a fresh temporary directory and `-metadir` per configuration, compares each run against its expected outcome in `CHECKS`, and exits non-zero if any result differs.

CI runs `node formal/live/run.mjs` with TLC 1.7.4 and `TLC_WORKERS=2` in [`.github/workflows/formal-live.yml`](../../.github/workflows/formal-live.yml) for pushes and pull requests that change `src/live/**`, `formal/live/**` or that workflow, on the branches listed there.

## Recorded results

Run with TLC2 Version 2.19 (v1.7.4, `TLC_WORKERS=2`) on `795fe5753` (`jods@7.0.0`):

| Id | Config | Mode | Bounds (`MAX_TS`, `MAX_RESTARTS`, `VALUE_REFUSALS`, `MAX_DISK`, `ALLOW_SECRET`) | Result | States generated | Distinct | Depth |
|---|---|---|---|---|---:|---:|---:|
| `no-refusal` | `LiveProtocolNoRefusal.cfg` | `fixed` | 2, 1, n/a, 4, TRUE | pass | 322,800 | 131,036 | 16 |
| `fixed` | `LiveProtocol_fixed.cfg` | `fixed` | 2, 1, TRUE, 4, TRUE | pass | 355,226 | 138,301 | 16 |
| `fixed-key` | `LiveProtocol_fixed_key.cfg` | `fixed` | 2, 0, FALSE, 5, TRUE | pass | 383,190 | 139,892 | 16 |
| `fixed-disk5` | `LiveProtocol_fixed_disk5.cfg` | `fixed` | 2, 0, TRUE, 5, TRUE | pass | 399,186 | 146,484 | 16 |
| `fixed-ts3` | `LiveProtocol_fixed_ts3.cfg` | `fixed` | 3, 0, TRUE, 6, FALSE | pass | 693,353 | 231,566 | 19 |
| `fixed-ts3-reach` | `LiveProtocol_fixed_ts3_reach.cfg` | `fixed` | 3, 0, TRUE, 6, FALSE | violates `NoQuiescentTs3WithThreeWrites` (reachability check) | 333,080 | 125,182 | 13 |
| `v700` | `LiveProtocol_v700.cfg` | `v700` | 2, 0, FALSE, 6, TRUE | violates `RefusedGoneEverywhere` (pre-fix #740) | 3,131 | 1,798 | 6 |
| `fixed-attempt` | `LiveProtocol_fixed-attempt.cfg` | `fixed-attempt` | 2, 1, FALSE, 6, TRUE | violates `RefusedGoneEverywhere` (pre-fix #741) | 1,191,901 | 493,163 | 13 |
| `v700-done` | `LiveProtocol_v700_done.cfg` | `v700` | 2, 0, FALSE, 6, TRUE | violates `AllowedWritesSettled` (pre-fix #742) | 18,470 | 9,404 | 8 |
| `v700-lost` | `LiveProtocol_v700_lost.cfg` | `v700` | 2, 0, TRUE, 6, TRUE | violates `ConcurrentAllowedWriteNeverLost` (pre-fix #741) | 322,400 | 137,355 | 13 |
| `fixed-attempt-lost` | `LiveProtocol_fixed-attempt_lost.cfg` | `fixed-attempt` | 2, 0, TRUE, 6, TRUE | violates `ConcurrentAllowedWriteNeverLost` (pre-fix #741) | 278,400 | 123,703 | 13 |
| `v700-lost-general` | `LiveProtocol_v700_lost_general.cfg` | `v700` | 2, 0, TRUE, 6, TRUE | violates `AllowedWriteNeverLost` (pre-fix #741 / #752) | 15,952 | 8,259 | 8 |

Every `fixed` invariant configuration above checks all 7 invariants (`RefusedGoneEverywhere`, `TabsConvergeWithServer`, `ConfirmedNeverLost`, `AllowedWritesSettled`, `AllWritesSettled`, `AllowedWriteNeverLost`, and `ConcurrentAllowedWriteNeverLost`).

An additional larger-bound offline check with `MODE = "fixed"`, `MAX_TS = 2`, `MAX_RESTARTS = 0`, `VALUE_REFUSALS = TRUE`, `MAX_DISK = 6`, `ALLOW_SECRET = TRUE` also passed all 7 invariants (2,069,042 states generated, 693,785 distinct, depth 19, 2m 25s with 4 workers). It is omitted from `CHECKS` to keep CI runtime bounded.

## Limitations

- The model has only 2 tabs and 2 keys, with the small bounds above. There is one server, and only tab A connects to it.
- `Init` starts both tabs after a server start, so `shared(r)` ([`src/live/changes.ts:219`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L219)) is always true, and writes made before a tab's first server `hi` are not modeled. The model simplifies later pre-`hi` refusal retention (`eb6c33c37`), `r.u` restoration (`7f212f3aa`, `e982c7990`), and `r.k` active-sync gating (`c870fd0d6`); see ([`src/live/changes.ts:375-379`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L375-L379), [`src/live/changes.ts:635-645`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L635-L645)) for the current 7.0.0 retention logic.
- On `isNewStart` or `isAll`, `replace()` ([`src/live/changes.ts:407-424`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L407-L424)) keeps pending `wait` ops in place while the model resets `tVal`. This is a transient difference only; pending ops stay in `tWait` and are restored or resent.
- `MakeDiskMsg` computes `from` from the new `at` rather than the previous `told` ([`src/live/equal.ts:11-14`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/equal.ts#L11-L14)), and the model omits `r.u` and the `late` filter ([`src/live/equal.ts:48-51`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/equal.ts#L48-L51)), which only matter with deletes or nested paths.
- No clock skew, clock correction or timestamp rewriting (`fix` / `r.n` renumbering).
- No `forget()` and no tombstone eviction. Deletions, lists and nested objects are not modeled.
- No contention between two servers over one server file. Server writes are saved atomically, and storage and file-write failures are not modeled.
- Tabs do not close, reload or open again, and the model does not load a new tab from `localStorage` or model `holdWrites` during initial load / bfcache (#757, [`src/live/changes.ts:12-19`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/changes.ts#L12-L19), [`src/live/saved.ts:53-70`](https://github.com/clamstew/jods/blob/795fe5753f573a3cdbe03db1802c6c3251fc431d/src/live/saved.ts#L53-L70)). Storage compaction is omitted.
- Permissions depend only on the key by default. With `VALUE_REFUSALS = TRUE`, writes to `k1` are also refused above value 1. The no-refusal variant allows every write.
- TLC proves properties only of this abstraction, within the bounds checked. It does not prove the JavaScript implementation correct.
