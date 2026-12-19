---
"jods": patch
---

Fix `jods/sync` `patch()` so it applies `diff()` output for arrays and `{ __added }` / `{ __removed }` markers. Remote stores now receive real array values instead of raw diff objects. Trailing array removals shrink length. `__proto__`, `constructor`, and `prototype` keys are ignored.
