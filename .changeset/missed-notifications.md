---
"jods": major
---

A write now reaches every subscriber that depends on it, and the first error is thrown after that. Several cases broke this rule:

- A subscriber that threw could stop others from hearing about a write, and left `json()` on the old value.
- An error from a subscriber that reads a `computed()` was swallowed in some cases. It is now thrown to the code that made the write, like any other subscriber error.
- `setState({ key: computed(...) })` returned `null` and notified nobody.
- Replacing a `computed()` did not notify other stores' subscribers, or computeds that read it. Inside `batch()` it notified nobody.
- Inside `batch()`, what a computed's setter wrote reached nobody.
- When a subscriber wrote during a write, `setState()`, undo or batch, others could be left on an older value. A `(state, previous)` subscriber now gets the state after that write. If it had not been told about the first change yet, it gets one call that covers both, with `previous` from before the first.
- A subscriber that reads the whole store (`getState()`, `json()`) and threw once was no longer called for keys it had not read directly.
- After `commitBatch()` inside a nested `batch()` that then threw, later writes in the outer batch were never delivered.
- `computed(() => json(store).x)` could stay stale when `history` was attached or after a batch.
- `json()` returned `0` for `-0` next to a nested `computed()`.

If `batch()` ends with a `beginBatch()` still open on the same store, later writes to that store now wait for its `commitBatch()`. Before, some of them were recorded right away and others waited.

Not changed: a subscriber is not called again for what *another* subscriber writes while it is itself still running, and `markComputedDirty()` inside a batch does not call the computed's subscribers.

At the end of a batch, a store's own subscribers and those of other stores that read it can run in a different order than before.
