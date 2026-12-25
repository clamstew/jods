---
"jods": patch
---

A subscriber of one store that reads another store as a whole, with `json(other)` or `other.getState()`, is now also called after every change of that other store. Before, it was only called for its own store, and stayed out of date. It is still called for every change of its own store.

The same goes for an element: `json(store)` or `getState()` in `render()` now follows that store without declaring it.
