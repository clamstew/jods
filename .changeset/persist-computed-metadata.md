---
"jods": patch
---

Keep `jods/persist` metadata off the store so `"Symbol()"` no longer leaks into snapshots, and skip `computed()` properties on save and load so restoring storage does not throw. Array elements that already hold `computed()` properties are merged in place on load. Fixes #204.
