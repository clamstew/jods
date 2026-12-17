---
"jods": patch
---

Perf: cache `json()` snapshots with structural sharing so unchanged nested objects keep identity and snapshot-after-write is cheap. Repeated `json(store)` with no writes returns the same root object. Treat snapshots as read-only. Fixes #71.
