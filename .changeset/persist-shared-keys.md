---
"jods": minor
---

In development, `persist(storage, [a, b], { key })` from `jods/persist` says when two of its stores have the same key with different values. Only the value of the last store is saved, and after a reload the first store gets it. The hint names the key and two ways out: another name for it in one store, or a `persist()` with its own `key` for each store. Production builds, and what is saved, are the same as before.
