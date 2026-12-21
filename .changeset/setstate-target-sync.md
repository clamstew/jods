---
"jods": patch
---

Keep the store proxy target in sync when `setState` writes keys, and warn in development when `setState` targets a read-only `computed()` key.
