# formal/live

A bounded TLA+ model of the `jods/live` sync protocol. The source references below are pinned to [3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f](https://github.com/clamstew/jods/tree/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f). `src/live` at `84858843fe9d0d57351a21c033c65d22bd492c13` is identical. Unlike the models in [`formal/protocols`](../protocols/README.md), this model is not replayed automatically against the build, so update it and its references when the source changes.

## What the model abstracts

Two browser tabs, A and B, share a store with two flat keys, `k1` and `secret`. Tab A runs `persist()` and `sync()` and is the only tab connected to one server. Tab B runs `persist()` only, so its writes reach the server through tab A. Each write is a last-writer-wins operation with a timestamp, an author and a value. The higher timestamp wins, and tab B wins ties.

In `LiveProtocol.tla`, the server accepts `k1` if the write is later than its current value, and refuses every write to `secret`. When `VALUE_REFUSALS = TRUE`, the server also refuses writes to `k1` whose value is greater than 1 ([`src/live/serve.ts:93-105`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L93-L105)). Each write's value equals its timestamp, so on `k1` a write at timestamp 1 is allowed and a write at timestamp 2 is refused. `LiveProtocolNoRefusal.tla` is a separate copy in which the server allows writes to both keys, with a smaller limit on stored cross-tab messages. Keep changes to the shared protocol in sync between the two files.

| Mode | Behavior |
|---|---|
| `v700` | The implementation at the pinned commit. Tabs do not send refusal decisions to other tabs. |
| `fixed-attempt` | Tabs send the set of writes the server refused, and the receiving tab removes exactly those writes from its values and waiting set. This is an attempt, not a complete fix. It still fails. |

The WebSocket between tab A and the server is modeled as two FIFO queues. Cross-tab messages are an append-only log representing `localStorage`. Each tab reads any message it has not yet seen, so cross-tab delivery can be out of order.

## Mapping to the source

| Model action | What it does | Source |
|---|---|---|
| `Init` | Both tabs and the server start empty, with tab A already connected. | [`src/live/index.ts:45-59`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/index.ts#L45-L59); [`src/live/serve.ts:20-43`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L20-L43) |
| `Later`, ordering | Compares timestamps and authors. | [`src/live/changes.ts:14`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L14); [`src/live/changes.ts:23-25`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L23-L25) |
| `MakeDiskMsg` | Builds an incremental or full cross-tab message. In `v700`, no decision about refused writes is included. | [`src/live/equal.ts:10-25`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/equal.ts#L10-L25); [`src/live/saved.ts:53-88`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/saved.ts#L53-L88) |
| `TabWrite` | A tab writes locally, replaces its waiting write for that key, stores a cross-tab message, and sends to the server if it is tab A and connected. | [`src/live/changes.ts:358-370`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L358-L370); [`src/live/changes.ts:418-426`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L418-L426); [`src/live/changes.ts:552-556`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L552-L556); [`src/live/page.ts:16-25`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/page.ts#L16-L25) |
| `ServerRecv` | The server answers a handshake, or accepts or refuses writes, saves its state and replies. | [`src/live/serve.ts:93-110`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L93-L110); [`src/live/serve.ts:111-153`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L111-L153); [`src/live/file.ts:13-26`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/file.ts#L13-L26); [`src/live/file.ts:74-112`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/file.ts#L74-L112) |
| `ServerCrashRestart` | The server restarts from its saved file with a new start. The connection and in-flight WebSocket messages are dropped. | [`src/live/serve.ts:20-32`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L20-L32); [`src/live/file.ts:114-121`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/file.ts#L114-L121); [`src/live/page.ts:26-35`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/page.ts#L26-L35) |
| `TabAReconnect` | Tab A sends a handshake. Writes during a crash remain waiting and are sent again after the handshake reply. | [`src/live/page.ts:37-39`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/page.ts#L37-L39); [`src/live/page.ts:62-66`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/page.ts#L62-L66); [`src/live/page.ts:71-72`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/page.ts#L71-L72) |
| `TabARecvServer` | Tab A matches the reply to an outstanding request, removes refused writes, applies server writes, records refusals and notifies tab B. | [`src/live/page.ts:41-69`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/page.ts#L41-L69); [`src/live/changes.ts:358-389`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L358-L389); [`src/live/changes.ts:558-596`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L558-L596); [`src/live/equal.ts:17-24`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/equal.ts#L17-L24); [`src/live/changes.ts:364-366`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L364-L366) |
| `TabRecvDisk` | A tab reads an unseen cross-tab message, merges it, filters writes at or below the per-sender `done` mark, and tab A forwards new waiting writes to the server. | [`src/live/equal.ts:26-51`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/equal.ts#L26-L51); [`src/live/saved.ts:18-49`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/saved.ts#L18-L49); [`src/live/changes.ts:358-370`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L358-L370); [`src/live/changes.ts:558-576`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L558-L576); [`src/live/page.ts:21-25`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/page.ts#L21-L25); [`src/live/changes.ts:364-366`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L364-L366) |

When a tab applies a later write, it removes the earlier waiting writes to the same key, as [`src/live/changes.ts:364-366`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L364-L366) does. For refusals from one sender, the model records the highest timestamp among the refused writes.

Each local write is unique because it carries its author and a timestamp that increases with every write by that tab. The server can still receive the same write more than once, for example when tab A forwards a write from another tab or resends waiting writes after reconnecting. These retransmissions remain in the model. If the server already has that write, it treats the repeat as known rather than refused ([`src/live/serve.ts:107-110`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L107-L110), [`src/live/serve.ts:126`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L126), [`src/live/serve.ts:142`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L142)).

In `fixed-attempt` mode, an incoming cross-tab write is filtered only against the explicit set of refused writes, replacing the sender-mark filter used by `v700`.

`written`, `confirmed` and `refusedOps` record history for checking the results. They do not affect any transition.

## Invariants

`Quiescent` means tab A is connected, both WebSocket queues are empty, and both tabs have read every cross-tab message.

| Invariant | Meaning |
|---|---|
| `RefusedGoneEverywhere` | When quiescent, `secret` is empty in both tabs. This is checked only in `LiveProtocol.tla`, where every write to `secret` is refused. It checks the values shown by the two modeled tabs, not the stored `localStorage` messages directly. |
| `TabsConvergeWithServer` | When quiescent, both tabs have the same values, including operation metadata, as the server. |
| `ConfirmedNeverLost` | In every state, each write confirmed to tab A is still on the server or has been replaced by a later write. This includes states after a server restart. |
| `AllWritesSettled` | When quiescent without refusals (`LiveProtocolNoRefusal.tla`), neither tab is still waiting to deliver any write. Carries over the settling and durability check from the retired 6.x `PersistTabs` and `PersistSync` models. |
| `AllowedWritesSettled` | When quiescent, neither tab is still waiting to deliver a write to `k1`. Checked separately by the `v700-done` configuration in `LiveProtocol.tla`. A discarded write is no longer waiting, so this does not detect every lost write. |
| `AllowedWriteNeverLost` | When quiescent, every write that the server would allow is on the server and in both tabs, unless a later allowed write to the same key superseded it. A later refused write does not count as a superseding write. |
| `ConcurrentAllowedWriteNeverLost` | A specific case of `AllowedWriteNeverLost` for #741. When quiescent, the server must not be missing the latest allowed write to a key if another tab wrote a later, refused value to that same key. Any violation also violates `AllowedWriteNeverLost`. |

There are no liveness properties. The quiescent properties say nothing about states where messages are stuck or where the server has crashed and tab A has not reconnected.

## Bounds and configurations

| Runner id | Configuration | Mode | `MAX_TS` | `MAX_RESTARTS` | Cross-tab message limit | Expected result |
|---|---|---|---|---|---|---|
| `no-refusal` | `LiveProtocolNoRefusal.cfg` | `v700` | 2 | 1 | 4 | pass |
| `v700` | `LiveProtocol_v700.cfg` | `v700` | 2 | 0 | 6 | violates `RefusedGoneEverywhere` |
| `fixed-attempt` | `LiveProtocol_fixed-attempt.cfg` | `fixed-attempt` | 2 | 1 | 6 | violates `RefusedGoneEverywhere` |
| `v700-done` | `LiveProtocol_v700_done.cfg` | `v700` | 2 | 0 | 6 | violates `AllowedWritesSettled` |
| `v700-lost` | `LiveProtocol_v700_lost.cfg` | `v700`, value refusals | 2 | 0 | 6 | violates `ConcurrentAllowedWriteNeverLost` |
| `fixed-attempt-lost` | `LiveProtocol_fixed-attempt_lost.cfg` | `fixed-attempt`, value refusals | 2 | 0 | 6 | violates `ConcurrentAllowedWriteNeverLost` |
| `v700-lost-general` | `LiveProtocol_v700_lost_general.cfg` | `v700`, value refusals | 2 | 0 | 6 | violates `AllowedWriteNeverLost` |

`MAX_TS` limits the timestamp of new writes, and each tab must increase its timestamp with every write. `MAX_RESTARTS` limits server restarts. The cross-tab limit counts every message appended to `disk`. `TabWrite` and `TabARecvServer` are disabled once that limit is reached, so some reachable states are cut off by the bound rather than by the protocol. Only the invariants listed in each `.cfg` file are checked for that configuration. `VALUE_REFUSALS` is `TRUE` only in the three lost-write configurations and `FALSE` in the other `LiveProtocol` configurations.

## Counterexamples and issues

- **`v700`: [#740](https://github.com/clamstew/jods/issues/740), 7.0 ship-blocker.** Tab A writes `secret` and saves that write to the shared storage. The server refuses it, and tab A receives the refusal and removes the write ([`src/live/serve.ts:141-150`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/serve.ts#L141-L150); [`src/live/changes.ts:564-568`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L564-L568); [`src/live/changes.ts:593`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L593)). Tab B then reads the earlier stored write, which is still pending, and applies it because its own `done` mark does not cover it ([`src/live/equal.ts:49`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/equal.ts#L49); [`src/live/changes.ts:572-574`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L572-L574)). Tab B reads tab A's full update afterwards, but that update does not remove the refused write, so tab B keeps it, including in its waiting set. The same failure occurs if tab B reads the original write before the server refuses it. Tabs omit `done` from their messages ([`src/live/equal.ts:14-19`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/equal.ts#L14-L19)). A full message sent after a refusal has `from = 0` when nothing has been forgotten, so the replacement condition at [`src/live/equal.ts:37`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/equal.ts#L37) is false.
- **`fixed-attempt`: [#741](https://github.com/clamstew/jods/issues/741), 7.0 ship-blocker.** Tab A writes `k1` and then `secret` at timestamp 2. Tab B writes `secret` at timestamp 1. After tab A has sent its writes, it receives tab B's write and drops it because tab A's value is later ([`src/live/changes.ts:572-575`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L572-L575)). The server refuses tab A's `secret`, and tab A removes it. Tab B still has its earlier write, which never reached the server. In this model both writes to `secret` are forbidden by key. The JavaScript reproduction of #741 uses a value-dependent permission rule on one key: tab B's earlier write is allowed and tab A's later write is refused. The same loss occurs there, and an allowed write disappears. The lost-write configurations below reproduce that case directly.
- **`v700-done`: [#742](https://github.com/clamstew/jods/issues/742), minor.** Tab B writes the allowed `k1` at timestamp 1 and `secret` at timestamp 2. Tab A receives the second write first and the server refuses it. Tab A records timestamp 2 for tab B ([`src/live/page.ts:56-57`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/page.ts#L56-L57)), then drops tab B's earlier `k1` write ([`src/live/equal.ts:49`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/equal.ts#L49)). This requires out-of-order delivery between tabs. Normal `storage` events are ordered, but reading saved storage when a page returns, or reconnecting, can reorder it.
- **`v700-lost` and `fixed-attempt-lost`: [#741](https://github.com/clamstew/jods/issues/741), 7.0 ship-blocker.** Both modes have the same sequence. Tab A writes the allowed `k1 = 1`, then the refused `k1 = 2`. Tab B concurrently writes the allowed `k1 = 1`, which is later than tab A's first write and earlier than tab A's second. The server accepts tab A's first write and refuses its second. Before receiving the second reply, tab A receives tab B's write and discards it ([`src/live/changes.ts:572-575`](https://github.com/clamstew/jods/blob/3ffd2113eb5bd2e1c005917a418bf5c9c7c6b32f/src/live/changes.ts#L572-L575)). Tab A then removes its refused write and restores its own first value. Tab B reads tab A's second write, which replaces tab B's write. At the end, tab B's allowed write is nowhere. In `v700`, tab B still shows tab A's refused write. In `fixed-attempt`, tab B removes that refused write and shows tab A's first value, so the server and both tabs converge even though the allowed write was lost.
- **`v700-lost-general`.** The shortest counterexample to the general invariant is a different loss. Tab B writes the allowed `k1 = 1` and then overwrites it in the same tab with the refused `k1 = 2`. Tab A receives the second write first, the server refuses it, and tab A later drops tab B's first write. The dedicated `v700-lost` and `fixed-attempt-lost` configurations isolate the concurrent case.

The original `v700` and `fixed-attempt` configurations stop at the first counterexample TLC finds, which is a violation of `RefusedGoneEverywhere`. The `v700-done` configuration is separate because the shorter #740 counterexample would otherwise hide #742. All three issues were reproduced with JavaScript before this directory was added; see the [review on #707](https://github.com/clamstew/jods/issues/707#issuecomment-8291660420).

## Run

Needs Node.js, Java 17 or newer, and `tla2tools.jar`. No build or installed dependencies are needed. Use TLC v1.7.4, the version pinned by the formal protocols workflow (SHA-256 `936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88`).

From the repository root:

```bash
TLA2TOOLS_JAR=/path/to/tla2tools.jar node formal/live/run.mjs
TLA2TOOLS_JAR=/path/to/tla2tools.jar node formal/live/run.mjs --trace v700
```

The runner reads the jar from `TLA2TOOLS_JAR` and defaults to `formal/tools/tla2tools.jar`. With no arguments it runs every configuration. One or more runner ids restrict the run. `--trace` prints counterexamples and `--keep` keeps the temporary directory with the TLC logs. `TLC_WORKERS` defaults to 2, and `JAVA` selects the Java executable. Each run creates a unique temporary directory for its copies of the specifications, its configurations and the TLC state, and removes it afterwards.

The runner exits 0 only if every selected result matches the expectation in `CHECKS` in `run.mjs`. A different violated invariant, a missing counterexample, an unexpected counterexample, or a TLC error makes it exit 1. An unregistered `.cfg` file also fails. Deadlock checking is disabled because the bounded model ends when no writes or messages remain. This runner is not part of CI or the `formal/protocols` suite.

## Recorded results

TLC v1.7.4 (TLC2 Version 2.19), 2 workers:

| Runner id | Result | States generated | Distinct states | Depth | Time |
|---|---|---|---|---|---|
| `no-refusal` | pass | 303,904 | 119,332 | 16 | 23.2 s |
| `v700` | violates `RefusedGoneEverywhere` | 2,724 | 1,805 | 6 | 3.6 s |
| `fixed-attempt` | violates `RefusedGoneEverywhere` | 1,378,809 | 585,771 | 13 | 43.3 s |
| `v700-done` | violates `AllowedWritesSettled` | 16,115 | 9,004 | 8 | 2.8 s |
| `v700-lost` | violates `ConcurrentAllowedWriteNeverLost` | 273,775 | 121,696 | 13 | 12.1 s |
| `fixed-attempt-lost` | violates `ConcurrentAllowedWriteNeverLost` | 319,762 | 144,099 | 13 | 13.3 s |
| `v700-lost-general` | violates `AllowedWriteNeverLost` | 10,391 | 6,094 | 8 | 3.5 s |

Only `no-refusal` explored its whole bounded state space. The other runs stopped at a counterexample, and their state counts can vary between runs with more than one worker. Time is wall-clock time, including Java startup.

## After #740, #741 and #742 are fixed

1. Add a new mode, for example `fixed-release`, to `LiveProtocol.tla`, and add it to the `ASSUME` list. Change the actions under that mode to match the implementation that landed. Do not reuse `fixed-attempt`, which is known to fail. Mirror any relevant protocol changes in `LiveProtocolNoRefusal.tla`.
2. Add `LiveProtocol_fixed-release.cfg` with that mode, `VALUE_REFUSALS = TRUE`, and all of the general invariants: `RefusedGoneEverywhere`, `TabsConvergeWithServer`, `ConfirmedNeverLost`, `AllowedWritesSettled` and `AllowedWriteNeverLost`. Include at least one server restart.
3. Register the configuration in `CHECKS` in `run.mjs` with `expect: "pass"`. Keep `v700` as a historical mode, or switch an existing configuration to the new mode and change its `expect` to `"pass"`. If a partial fix removes one counterexample, TLC may find a different violation; update the expectations deliberately.
4. Update the pinned commit, the source links and the recorded results in this file, then run `node formal/live/run.mjs`.

## Limitations

- The model has only 2 tabs and 2 keys, with the small bounds above. There is one server, and only tab A connects to it.
- No clock skew, clock correction or timestamp rewriting.
- No `forget()` and no tombstone eviction. Deletions, lists and nested objects are not modeled.
- No contention between two servers over one server file. Server writes are saved atomically, and storage and file-write failures are not modeled.
- Tabs do not close, reload or open again, and the model does not load a new tab from `localStorage`. Storage compaction is omitted.
- Permissions depend only on the key by default. With `VALUE_REFUSALS = TRUE`, writes to `k1` are also refused above value 1. The no-refusal variant allows every write.
- TLC proves properties only of this abstraction, within the bounds checked. It does not prove the JavaScript implementation correct.
