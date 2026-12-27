# Sync multitab

Cross-tab store sync over a real `BroadcastChannel` in Chromium.

## What exists

| Import | Exports |
| --- | --- |
| `jods/sync` | `sync`, `syncWithBroadcastChannel`, `createSyncStatusTracker`, `patch`, `SyncConnectionStatus`, related types |
| `jods` | `store` |

`sync(socket, store, options?)` expects a `SyncSocket`-like first argument (`BroadcastChannel` works). Wrong argument order throws `TypeError("(socket, store)")`.

`syncWithBroadcastChannel(store, channelName, options?)` opens the channel, calls `sync`, and returns a stop that also closes the channel.

## How to drive it in a real browser

1. Open **two pages** in the **same** `BrowserContext` (shared origin, `BroadcastChannel`, and `localStorage`).
2. On each page: `const s = store({ n: 0 })`; `sync(new BroadcastChannel("name"), s, { throttleMs: 0 })` or `syncWithBroadcastChannel(s, "name", { throttleMs: 0 })`.
3. Write on page A; wait until page B shows the same value (and the reverse).
4. Optionally pair with `persist` from `jods/persist/local` (see [persist-storage](persist-storage.md)).

Spec: `tests/browser/sync-multitab.spec.ts`.

## Key invariants

- Last write wins across tabs; no endless ping-pong loop when both tabs are synced.
- Stop functions unsubscribe cleanly; closing a tab should not corrupt the other.
- Shared context is required: separate browser contexts do not share `BroadcastChannel`.

## What jsdom hides

- Real `BroadcastChannel` delivery between two browsing contexts.
- Timing / event-loop ordering that Vitest mocks can paper over.
- Interaction with real `localStorage` when persist is also attached.
