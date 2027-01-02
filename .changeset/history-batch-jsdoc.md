---
"jods": patch
---

The `history()` docs no longer say `batch(notes, fn)` makes one undo step. One turn of your code is already one step. `batch(fn)` runs `fn`, then flushes every store.
