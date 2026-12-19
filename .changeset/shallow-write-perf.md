---
"jods": patch
---

Speed up shallow writes by skipping eager `getState` snapshots before/after each set. Notify builds a cheap copy-on-write snapshot from the last delivered state (or a full snapshot when computeds are present), which cuts allocation on the hot path while preserving `(state, previousState)` semantics for subscribers, history, batch, nested notify (#72), and `json()` structural sharing.

`pb` is advanced before subscribers run (so writes inside a listener stick), restored via `try/finally` if a listener throws, refreshed on nested root-signal replacements (array mutators / depth-1 deletes), and kept private from the object handed to subscribers.

`setState` matches main’s bulk-update semantics: no notify on no-ops, own keys only, skips read-only computed keys, and notifies only matching dependency subscribers plus globals.
