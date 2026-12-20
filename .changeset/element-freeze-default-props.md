---
"jods": patch
---

Deep-freeze plain-object and array `static props` defaults on `JodsElement` in development, and warn once per mutable default. Nested objects and arrays are frozen too. `store()` proxies, callbacks, and class instances stay mutable. The `jods/element` development export ships `dist/element.dev.js` and `dist/element.dev.cjs`. Production `dist/element.js` stays stripped (0 B). Closes #156.
