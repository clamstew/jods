# Persist local storage

`jods/persist/local` in Chromium, alone and beside `jods/sync`.

## What exists

| Import | Exports |
| --- | --- |
| `jods/persist/local` | `persist` (plus `LocalPersistOptions` / `WebPersistOptions` types) |
| `jods` | `store` |

Overloads: `persist(store)`, `persist(store, options)`, `persist(store, key, options)`. Default key is `"jods"`. Loads existing `localStorage` before returning; debounced saves (default `debounceMs: 100`); listens for cross-tab `storage` events.

Related entries **not** covered by the Chromium suite unless added later: `jods/persist`, `jods/persist/session`, `jods/persist/indexeddb`, `jods/persist/adapters`.

## How to drive it in a real browser

1. Tab A: `persist(store, "key", { debounceMs: 0 })` (or small debounce), write a value, wait for persistence.
2. Tab B (same origin context): create a store + `persist` with the same key, or reload a page and assert the loaded value.
3. With sync: attach both `persist` and `sync` / `BroadcastChannel` on the same store in two tabs; assert no loop and last write preserved (see [#430](https://github.com/clamstew/jods/issues/430) territory).

Spec: `tests/browser/sync-multitab.spec.ts` (persist coexistence + reload).

## Key invariants

- Reload reads the last persisted value.
- Cross-tab `storage` updates apply without wiping a newer local write incorrectly when sync is also present.
- Persist stop removes listeners; damaged JSON is skipped without throwing into the page.

## What jsdom hides

- Real `localStorage` quota / structured clone behavior across two pages.
- Genuine `StorageEvent` delivery to other tabs (jsdom often needs manual `StorageEvent` dispatch).
- Coexistence timing with real `BroadcastChannel` sync.
