---
"jods": patch
---

Computed read-after-write is faster (getTrap resolves computed keys earlier; plain-key notify COW-patches when the changed key is not itself computed). Subscriber snapshots keep computed keys, getState/json subscribers are not double-notified, and computeds assigned via `setState` / mid-recompute reads are invoked correctly.
