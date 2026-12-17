---
"jods": patch
---

Speed up shallow writes by skipping eager `getState` snapshots before/after each set. Notify builds a cheap copy-on-write snapshot from the last delivered state (or a full snapshot when computeds are present), which cuts allocation on the hot path while preserving `(state, previousState)` semantics for subscribers, history, batch, nested notify (#72), and `json()` structural sharing.

Also slim `{ store }` by implementing `setState` via `batch` + per-key assigns (supports an updater function) instead of a separate bulk `setState_impl` path.
