---
"jods": patch
---

If `batch(store, fn)` throws, a `beginBatch()` of another store that `fn` opened is ended too. Later writes to that store notify again.
