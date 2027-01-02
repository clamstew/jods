---
"jods": patch
---

`persist()`, `sync()`, and `serve()` of `jods/live` take a `Store`, not a plain object. Before, `sync({ a: 1 }, "/live")` compiled and then crashed. After, TypeScript rejects a plain object.
