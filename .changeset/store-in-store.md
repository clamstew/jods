---
"jods": patch
---

A store inside a store shows changes made by its own name. With `const s = store({ box })`, an element, a `computed()` or another store's subscriber that read `s.box.a` drew again after `box.a++`, but saw the old value. `json(s)` kept the old value too, `persist()` saved it, `persist/local` left an extra key in the inner store after loading, and `json(s.box)` and `batch(s.box, ...)` threw an error. In development, the "circular reference" warning now comes only when a store ends up inside itself, not for every store in a store.

`json()` is also faster after `s.items = s.items.filter(...)` or `[...s.items, x]` when a row changes, and it keeps the other rows' objects when the computed value of one row changes.
