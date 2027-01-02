---
"jods": patch
---

`jods/stream` now has a development build. It uses the development `batch()`, so `batch(store, fn)` throws `TypeError: batch() takes only a function: use batch(fn)`. The production build stays 0 B.
