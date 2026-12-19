---
"jods": patch
---

`JodsElement` paints once on connect and coalesces follow-up paints across bound stores.
Store notifications go through `update()`, so an overridden `update()` still schedules them.
`render()` re-tracks the keys it reads on every paint, including when `update()` is overridden to call `_paint()`. Keys from branches that are no longer read stop notifying.
`update()` and observed attributes during the connect paint do not schedule another paint. A jods store write during the first connect paint does not repaint.
A reconnect or later paint that writes a store it reads follows up once.
If a store `subscribe()` throws, the error is reported and the element unsubscribes without calling `ondisconnect()`.
A `render()` that keeps calling `update()` is still stopped by the spin cap of 8, including with the `requestAnimationFrame` recipe.
With the default `update()`, store notifications still paint when a subclass stores its own value in `_queued`.
