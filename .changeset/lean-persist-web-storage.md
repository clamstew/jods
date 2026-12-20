---
"jods": minor
---

Add lean `jods/persist/local` and `jods/persist/session` subpaths for SSR-safe Web Storage persistence, merge nested objects and array items on load so live `computed()` properties stay in place, and skip `__proto__`, `constructor`, and `prototype` keys when rehydrating `jods/persist` snapshots.
