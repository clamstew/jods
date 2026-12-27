---
"jods": patch
---

`jods/persist/local` with `jods/sync` on the same store no longer loses the last write or loops across tabs. While `sync()` is active, `persist/local` still saves to `localStorage` but does not apply storage events from other tabs, so each change has one path. Stopping sync re-enables cross-tab storage takes. `persist/local` alone is unchanged.
