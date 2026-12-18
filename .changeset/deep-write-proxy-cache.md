---
"jods": patch
---

Nested child-proxy caching for deep writes: repeated reads reuse the same child proxy. Moved or shared subtrees refresh path attribution so nested writes still notify the correct root key and `json()` stays current.
