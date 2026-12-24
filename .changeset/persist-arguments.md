---
"jods": patch
---

fix(persist): `persist()` from `jods/persist` throws an error that shows the right call when the arguments are in another order. `persist(store, { key })` used to save nothing, and `persist(storage, store, "key")` saved under the key `"jods"`. No storage, or one without `getItem` such as `localStorage` on a Node 25 server, does not throw.
