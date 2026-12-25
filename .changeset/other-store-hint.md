---
"jods": minor
---

In development, the console says when an element shows an old value because `render()` reads a store with `json(store)` or `store.getState()`. An element follows such a store only when it declares it, with `stores = [store]`. The hint comes once for each kind of element, and only when the store has changed and the page still shows a value that is no longer in it. Published builds stay the same.
