---
"jods": patch
---

`persist()`, `sync()`, and `serve()` of `jods/live` accept a nested store object such as `store.user`. Before, those calls were type errors even though they work at runtime. After, they take an object. A number is still an error.
