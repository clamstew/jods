---
"jods": patch
---

A subscriber of one store that reads another store as a whole, with `json(other)` or `other.getState()`, is now also called after every change of that other store. Before, it was only called for its own store, and stayed out of date. It is still called for every change of its own store.

If such a subscriber also writes to the other store, its own write calls it again, as it already does with `other.key`. Subscribers of several stores that write to each other in this way can run many more times than before.

The same goes for an element: `json(store)` or `getState()` in `render()` now follows that store without declaring it.
