---
"jods": patch
---

A subscriber that reads the whole store with `json()` or `getState()`, and also a key or another store, keeps following the whole store when a later run reads nothing. Before, it missed changes from then on. One place where this showed: `sync()` with `throttleMs: 0` stopped sending when its socket delivers inside `send()`.
