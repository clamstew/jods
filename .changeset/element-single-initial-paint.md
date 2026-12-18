---
"jods": patch
---

`JodsElement` paints once on connect, coalesces follow-up paints across bound stores, re-tracks which keys `render()` reads (including when `update()` is overridden to call `_paint()`), and stops listening to keys from branches that are no longer read. Warm `computed()` values and empty/gated first paints stay reactive. `getState()` during `render()` tracks the whole store. A `render()` that writes its own store schedules follow-up paints until the value settles or the documented spin cap of 8 is reached.
