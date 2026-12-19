---
"jods": patch
---

Deep-freeze plain-object and array `static props` defaults on `JodsElement` in development, and warn once per mutable default. Nested objects and arrays are frozen too. `store()` proxies, callbacks, and class instances stay mutable. Production builds strip the freeze and warning (0 B). Closes #156.
