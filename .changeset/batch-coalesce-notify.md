---
"jods": patch
---

`store.batch` / `beginBatch`…`commitBatch` now notify each subscriber once per outermost batch instead of once per write. Signal writes defer callbacks while a batch is open (including nested property writes), then flush a single coalesced notification when the batch ends. Also stops re-applying already-applied top-level values at commit, which shrinks the `{ store }` bundle slightly.
