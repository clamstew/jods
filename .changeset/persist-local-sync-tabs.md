---
"jods": patch
---

`jods/persist/local` with `jods/sync` on the same store no longer loses the last write or loops across tabs. While `sync()` is active, `persist/local` still saves to `localStorage` but does not take values from other tabs, either on storage events or when saving, so each change has one path. Calling the same sync cleanup function more than once has no further effect. Stopping sync re-enables cross-tab storage takes. `persist/local` alone is unchanged.
