---
"jods": patch
---

`JodsElement` paints once on connect, coalesces follow-up paints across bound stores, re-tracks which keys `render()` reads (including when `update()` is overridden), and stops listening to keys from branches that are no longer read. Warm `computed()` values and empty/gated first paints stay reactive.
