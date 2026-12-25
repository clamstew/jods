---
"jods": minor
---

In development, `persist(storage, [a, b], { key })` from `jods/persist` says when two of its stores have the same key with different values. Only the value of the last store is saved, and after a reload the first store gets it. The hint names the key, and what to write instead: a `persist()` with its own `key` for each store. Production builds, and what is saved, are the same as before.
