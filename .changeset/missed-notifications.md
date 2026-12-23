---
"jods": major
---

When a subscriber throws, or writes to the store while it runs, the other subscribers are still told about the change, and the error is thrown once they have been. These cases are fixed:

- A subscriber that threw could stop others from hearing about a write, and left `json()` on the old value.
- An error from a subscriber that reads a `computed()` was swallowed in some cases. It is now thrown to the code that made the write, like any other subscriber error.
- `setState({ key: computed(...) })` returned `null` and notified nobody.
- Replacing a `computed()` did not notify other stores' subscribers, or computeds that read it. Inside `batch()` it notified nobody.
- Inside `batch()`, what a computed's setter wrote reached nobody.
- When a subscriber wrote during a write, `setState()`, undo or batch, others could be left on an older value. A `(state, previous)` subscriber now gets the state after that write. If it had not been told about the first change yet, it gets one call that covers both, with `previous` from before the first. On a store with a `computed()` key, `previous` can still be older than the change, after writes that nothing looked at.
- A subscriber that reads a `computed()` over another store could miss a change made while its own store was being written.
- A subscriber could be given the same `(state, previous)` pair twice when another store it reads changed during a write. The second call now goes from the state it was last shown to the state now.
- A subscriber that reads the whole store (`getState()`, `json()`) and threw once was no longer called for keys it had not read directly.
- After `commitBatch()` inside a nested `batch()` that then threw, later writes in the outer batch were never delivered.
- `computed(() => json(store).x)` could stay stale when `history` was attached or after a batch.
- With `history`, a batch during which a subscriber wrote was saved as two undo steps. It is now one.
- `json()` returned `0` for `-0` next to a nested `computed()`.

A write that a sealed or frozen store refuses now throws and changes nothing. Before, it could be half applied.

If `batch()` ends with a `beginBatch()` still open on the same store, later writes to that store now wait for its `commitBatch()`. Before, some of them were recorded right away and others waited.

Not changed: a subscriber is not called again for what *another* subscriber writes while it is itself still running, `markComputedDirty()` inside a batch does not call the computed's subscribers, `history.back()` and `forward()` do not pass on a subscriber's error, and a subscriber that threw on its first run is not told about other stores it read in that run.

At the end of a batch, a store's own subscribers and those of other stores that read it can run in a different order than before.
