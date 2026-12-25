---
"jods": patch
---

An element that reads a store as a whole in `render()`, with `json(store)` or `store.getState()`, now follows that store, also when it does not declare it. Before, the page stayed out of date.

This counts only for `render()`. What `onrender()` or a child reads this way is not followed, as before. An element that shows `json(store)` and in `onrender()` writes a new value to that store each time now renders again and again, as it already does with `store.key`.

Nothing changes for subscribers: `onUpdate(a, …)` follows `b.key`, but not `json(b)`. Read that through a `computed(() => json(b))`.
