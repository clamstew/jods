---
"jods": patch
---

`batch()` is faster: with 3 writes, 0.8 instead of 3.2 µs on a store without subscribers, 1.2 instead of 3.9 with one, 28 instead of 39 with 100. Each write after the first `batch()` is faster too.
