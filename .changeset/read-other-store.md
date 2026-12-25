---
"jods": patch
---

A subscriber or an element that reads another store as a whole, with `json(other)` or `other.getState()`, is now called after every change of that store. Before, no change of it called them, and a subscriber was called after every change of its own store instead.

Two things to know when you update:

- A subscriber of `a` that only reads `json(b)` is no longer called when `a` changes, as with `b.key` before. To follow `a` too, read what you need from it, or take its state: `a.subscribe((state) => …)`.
- An element that calls `json(store)` in `render()` now follows that store without declaring it.
