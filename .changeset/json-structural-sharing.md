---
"jods": patch
---

Perf: cache `json()` snapshots with structural sharing (reuses #79/#80 notifyGeneration + nested dirty keys; cache stays in tree-shakeable `json`). Fits hard `{ store }` ≤ 4.0 kB. Repeated `json(store)` with no writes returns the same root object. Treat snapshots as read-only. Fixes #71.
