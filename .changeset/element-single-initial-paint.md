---
"jods": patch
---

`JodsElement` paints once on connect, coalesces follow-up paints across bound stores, re-tracks which keys `render()` reads (including when `update()` is overridden to call `_paint()`), and stops listening to keys from branches that are no longer read. Store notifications go through `update()`, so an overridden `update()` still schedules those paints. Warm `computed()` values and empty/gated first paints stay reactive. `getState()` during `render()` tracks the whole store. A write during the first connect paint does not schedule another paint. A reconnect or move paint that writes a store it reads follows up so the display matches the store. A later paint that writes a store it reads follows up once. Writing a store inside `render()` can leave the displayed content behind the store. A `render()` that keeps calling `update()` is still stopped by the spin cap of 8.
