---
"jods": patch
---

Default `jods/persist` save and load skip keys that start with `Symbol(`, including `"Symbol(jods.neverPersist)"`. `isPersistStorage` is false for a class or function that has static `getItem` and `setItem`.
