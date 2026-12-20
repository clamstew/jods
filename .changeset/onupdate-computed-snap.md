---
"jods": patch
---

Evaluate top-level `computed()` keys on `onUpdate` snapshots so callbacks receive the same values as direct proxy reads (#197). Nested computed keys stay as wrappers; `json(store)` still evaluates them.
