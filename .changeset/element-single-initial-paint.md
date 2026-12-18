---
"jods": patch
---

`JodsElement` paints once on connect, coalesces follow-up paints across bound stores, re-tracks which keys `render()` reads (including when `update()` is overridden to call `_paint()`), and stops listening to keys from branches that are no longer read. Warm `computed()` values and empty/gated first paints stay reactive. `getState()` during `render()` tracks the whole store. A write during the connect paint does not schedule another paint. A later paint that writes a store it reads follows up once. A `render()` that keeps calling `update()` is still stopped by the spin cap of 8.
