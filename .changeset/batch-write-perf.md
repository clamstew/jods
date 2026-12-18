---
"jods": patch
---

`store.batch` / `beginBatch`…`commitBatch` plain-write hot path no longer records every change in the batch Map or bumps `STORE_GEN` per write (notify once at flush). Settable computeds inside a batch still defer through the changes Map and now stay correct when a computed key is replaced mid-batch (signal + target stay in sync). Batches are scoped per store so writes to another store inside `s1.batch(...)` still notify that store's subscribers. Batch flush only notifies dependency-tracked subscribers for nested roots dirtied in the batch (not every tracked key). Nested `json()` dirty tracking accumulates multiple roots so sequential nested writes under different keys stay visible.
