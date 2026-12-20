---
"jods": patch
---

Bump `STORE_GEN` before `store.setState()` notifies subscribers so `json(store)` inside `subscribe()`, `onUpdate()`, `jods/persist`, and `jods/sync` with `throttle: 0` sees the post-`setState` snapshot, including during `jods/history` `back()` / `forward()` / `travelTo()`. Fixes #218.
