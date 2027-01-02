# formal/live

A bounded TLA+ model of the `jods/live` sync protocol. The source references below are pinned to [8b10244e4b7833bd9816e5d2ac61e1d4852fcfff](https://github.com/clamstew/jods/tree/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff) (after the fixes for #740, #741, #742 and #752). Unlike the models in [`formal/protocols`](../protocols/README.md), this model is not replayed automatically against the build, so update it and its references when the source changes.

## What the model abstracts

Two browser tabs, A and B, share a store with two flat keys, `k1` and `secret`. Tab A runs `persist()` and `sync()` and is the only tab connected to one server. Tab B runs `persist()` only, so its writes reach the server through tab A. Each write is a last-writer-wins operation with a timestamp, an author and a value. The higher timestamp wins, and tab B wins ties.

In `LiveProtocol.tla`, the server accepts `k1` if the write is later than its current value, and refuses every write to `secret`. When `VALUE_REFUSALS = TRUE`, the server also refuses writes to `k1` whose value is greater than 1 ([`src/live/serve.ts:93-105`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/serve.ts#L93-L105)). Each write's value equals its timestamp, so on `k1` a write at timestamp 1 is allowed and a write at timestamp 2 (or 3) is refused. `LiveProtocolNoRefusal.tla` is a separate copy in which the server allows writes to both keys, with `Len(disk) < 4`. Keep changes to the shared protocol in sync between the two files.

| Mode | Behavior |
|---|---|
| `fixed` | The current implementation at `8b10244e4` (#740, #741, #742, #752). Tabs propagate exact refused ops in `out` (`r.x`), do not raise `r.n` (`done`) on refusal, keep another tab's overwritten pending write in `wait` and a tab's own overwritten pending write in `kept`, restore them on refusal, and resend remaining `wait` ops to the server. |
| `v700` | Historical pre-fix behavior (`3ffd2113e`). Tabs do not send refusal decisions to other tabs, and a refusal raises `r.done` and drops superseded pending writes. Kept as regression checks on the model. |
| `fixed-attempt` | Historical pre-fix partial attempt. Tabs send the set of refused writes and peers remove them from values and waiting sets, without keeping overwritten pending writes. Kept as regression checks on the model. |

The WebSocket between tab A and the server is modeled as two FIFO queues. Cross-tab messages are an append-only log representing `localStorage`. Each tab reads any message it has not yet seen, so cross-tab delivery can be out of order.

## Mapping to the source

| Model action | What it does | Source |
|---|---|---|
| `Init` | Both tabs and the server start empty, with tab A already connected. | [`src/live/index.ts:45-59`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/index.ts#L45-L59); [`src/live/serve.ts:20-43`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/serve.ts#L20-L43) |
| `Later`, ordering | Compares timestamps and authors. | [`src/live/changes.ts:14`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/changes.ts#L14); [`src/live/changes.ts:23-27`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/changes.ts#L23-L27) |
| `TabWrite` | Local write updates value, moves a replaced same-tab pending write to `kept` while keeping another tab's pending write in `wait`, posts to `localStorage`, and sends to server if tab A is connected. | [`src/live/changes.ts:218`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/changes.ts#L218); [`src/live/changes.ts:369-384`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/changes.ts#L369-L384); [`src/live/changes.ts:432-440`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/changes.ts#L432-L440); [`src/live/equal.ts:10-25`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/equal.ts#L10-L25); [`src/live/page.ts:16-25`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/page.ts#L16-L25) |
| `ServerRecv` | Handles `hi` or `ops`: checks `canWrite`, applies accepted writes, saves to server file, returns `ok`, `no` and current values for rejected keys. | [`src/live/serve.ts:93-150`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/serve.ts#L93-L150) |
| `ServerCrashRestart` | Server restarts from its persisted file with a new start epoch and drops the connection. | [`src/live/file.ts:13-27`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/file.ts#L13-L27); [`src/live/serve.ts:20-43`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/serve.ts#L20-L43) |
| `TabAReconnect` | Tab A opens a new connection and sends `hi`. | [`src/live/page.ts:26-40`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/page.ts#L26-L40) |
| `TabARecvServer` | Applies server reply, records `no` in `r.x` without raising `r.n`, restores `kept` and `wait` ops on refusal, prunes entries superseded by confirmed values, posts to `localStorage` with `out`, and resends remaining `wait` ops on `hi` or refusal. | [`src/live/page.ts:41-72`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/page.ts#L41-L72); [`src/live/changes.ts:573-632`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/changes.ts#L573-L632); [`src/live/equal.ts:10-25`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/equal.ts#L10-L25) |
| `TabRecvDisk` | Reads an unseen `localStorage` message: drops `m.out` and restores `kept`/`wait` via `take`, applies `m.sure` and prunes confirmed-superseded entries, applies `m.ops` while keeping pending losers in `wait` and moving same-tab replaced pending ops to `kept`, and forwards fresh pending ops to server from tab A. | [`src/live/equal.ts:26-57`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/equal.ts#L26-L57); [`src/live/changes.ts:376-379`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/changes.ts#L376-L379); [`src/live/changes.ts:573-632`](https://github.com/clamstew/jods/blob/8b10244e4b7833bd9816e5d2ac61e1d4852fcfff/src/live/changes.ts#L573-L632) |

## Invariants

All invariants except `ConfirmedNeverLost` are checked in quiescent states: tab A is connected, both WebSocket queues are empty, and both tabs have read every message in `localStorage`.

- `RefusedGoneEverywhere`: neither tab holds a value for `secret`.
- `TabsConvergeWithServer`: both tabs have the same values as the server on every key.
- `ConfirmedNeverLost`: every write confirmed to a client is still on the server or superseded by a later write, in every state (including after a crash and restart).
- `AllowedWritesSettled`: no tab is still waiting to send a write to the allowed key `k1`.
- `AllWritesSettled`: no tab is still waiting to send any write.
- `AllowedWriteNeverLost`: every allowed write is on the server and in both tabs, unless a later allowed write to the same key superseded it.
- `ConcurrentAllowedWriteNeverLost`: no allowed write is missing from the server when another tab wrote a later, refused value to the same key and no later allowed write superseded it.

## How to run

Requires Java and `tla2tools.jar` (TLC). By default the runner looks for `formal/tools/tla2tools.jar`; set `TLA2TOOLS_JAR` to override. Set `TLC_WORKERS` to change the worker count (default `2`).

```sh
node formal/live/run.mjs             # run every configuration
node formal/live/run.mjs fixed       # run one configuration by id
node formal/live/run.mjs --trace     # also print counterexample traces
node formal/live/run.mjs --keep      # keep temporary TLC logs
```

The runner uses a fresh temporary directory and `-metadir` per configuration, compares each run against its expected outcome in `CHECKS`, and exits non-zero if any result differs.

## Recorded results

Run with TLC2 Version 2.19 (v1.7.4, `TLC_WORKERS=2`) on `8b10244e4`:

| Id | Config | Mode | Bounds (`MAX_TS`, `MAX_RESTARTS`, `VALUE_REFUSALS`, `MAX_DISK`) | Result | States generated | Distinct | Depth |
|---|---|---|---|---|---:|---:|---:|
| `no-refusal` | `LiveProtocolNoRefusal.cfg` | `fixed` | 2, 1, n/a, 4 | pass | 322,800 | 131,036 | 16 |
| `fixed` | `LiveProtocol_fixed.cfg` | `fixed` | 2, 1, TRUE, 4 | pass | 346,549 | 138,301 | 16 |
| `fixed-key` | `LiveProtocol_fixed_key.cfg` | `fixed` | 2, 0, FALSE, 5 | pass | 377,978 | 139,892 | 16 |
| `fixed-disk5` | `LiveProtocol_fixed_disk5.cfg` | `fixed` | 2, 0, TRUE, 5 | pass | 393,739 | 146,484 | 16 |
| `fixed-ts3` | `LiveProtocol_fixed_ts3.cfg` | `fixed` | 3, 0, TRUE, 4 | pass | 159,902 | 69,495 | 13 |
| `v700` | `LiveProtocol_v700.cfg` | `v700` | 2, 0, FALSE, 6 | violates `RefusedGoneEverywhere` (pre-fix #740) | 2,775 | 1,856 | 6 |
| `fixed-attempt` | `LiveProtocol_fixed-attempt.cfg` | `fixed-attempt` | 2, 1, FALSE, 6 | violates `RefusedGoneEverywhere` (pre-fix #741) | 1,191,548 | 512,528 | 13 |
| `v700-done` | `LiveProtocol_v700_done.cfg` | `v700` | 2, 0, FALSE, 6 | violates `AllowedWritesSettled` (pre-fix #742) | 14,327 | 8,069 | 8 |
| `v700-lost` | `LiveProtocol_v700_lost.cfg` | `v700` | 2, 0, TRUE, 6 | violates `ConcurrentAllowedWriteNeverLost` (pre-fix #741) | 312,265 | 136,599 | 13 |
| `fixed-attempt-lost` | `LiveProtocol_fixed-attempt_lost.cfg` | `fixed-attempt` | 2, 0, TRUE, 6 | violates `ConcurrentAllowedWriteNeverLost` (pre-fix #741) | 268,935 | 123,177 | 13 |
| `v700-lost-general` | `LiveProtocol_v700_lost_general.cfg` | `v700` | 2, 0, TRUE, 6 | violates `AllowedWriteNeverLost` (pre-fix #741 / #752) | 13,849 | 7,835 | 8 |

Every `fixed` configuration above checks all 7 invariants (`RefusedGoneEverywhere`, `TabsConvergeWithServer`, `ConfirmedNeverLost`, `AllowedWritesSettled`, `AllWritesSettled`, `AllowedWriteNeverLost`, and `ConcurrentAllowedWriteNeverLost`).

An additional larger-bound offline check with `MODE = "fixed"`, `MAX_TS = 2`, `MAX_RESTARTS = 0`, `VALUE_REFUSALS = TRUE`, `MAX_DISK = 6` also passed all 7 invariants (2,069,042 states generated, 693,785 distinct, depth 19, 2m 25s with 4 workers). It is omitted from `CHECKS` to keep CI runtime bounded.

## Limitations

- The model has only 2 tabs and 2 keys, with the small bounds above. There is one server, and only tab A connects to it.
- No clock skew, clock correction or timestamp rewriting (`fix` / `r.n` renumbering).
- No `forget()` and no tombstone eviction. Deletions, lists and nested objects are not modeled.
- No contention between two servers over one server file. Server writes are saved atomically, and storage and file-write failures are not modeled.
- Tabs do not close, reload or open again, and the model does not load a new tab from `localStorage`. Storage compaction is omitted.
- Permissions depend only on the key by default. With `VALUE_REFUSALS = TRUE`, writes to `k1` are also refused above value 1. The no-refusal variant allows every write.
- TLC proves properties only of this abstraction, within the bounds checked. It does not prove the JavaScript implementation correct.
