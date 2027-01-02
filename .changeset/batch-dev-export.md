---
"jods": patch
---

`jods/batch` now has a development build. Calling `batch(store, fn)` there throws `TypeError: batch() takes only a function: use batch(fn)`. The production build stays 0 B.
