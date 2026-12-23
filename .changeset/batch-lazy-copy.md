---
"jods": patch
---

`batch()` and `beginBatch()` no longer deep-copy the whole store up front. The previous-state copy now happens only before the first nested write in the batch, so batching root-key writes costs the same on small and large stores.
