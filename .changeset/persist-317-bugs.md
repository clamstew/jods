---
"jods": patch
---

`persist(storage, [a, b], { key })` throws when two of its stores share a top-level key, instead of saving one value and giving it to the first store after a reload. Setting `store[NEVER_PERSIST]` no longer writes a `"Symbol(jods.neverPersist)"` key. `isPersistStorage` is false for a class or function that has static `getItem` and `setItem`.
