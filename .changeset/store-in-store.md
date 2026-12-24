---
"jods": patch
---

A store inside a store shows changes made by its own name. With `const s = store({ box })`, an element, a `computed()` or another store's subscriber that read `s.box.a` drew again after `box.a++`, but saw the old value. `json(s)` kept the old value too, `persist()` saved it, `persist/local` left an extra key in the inner store after loading, and `json(s.box)` and `batch(s.box, ...)` threw an error. In development, the "circular reference" warning now comes only when a store ends up inside itself, not for every store in a store.

`json()` of a store that holds another store reads everything at each call. Keep large lists in one store.
