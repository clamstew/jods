---
"jods": patch
---

The `history()` docs no longer say `batch(notes, fn)` makes one undo step. One turn of your code is already one step. `batch()` checks the store it is given, then flushes every store.
