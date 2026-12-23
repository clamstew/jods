---
"jods": major
---

Every subscriber now runs for every write, and the first error is thrown after that. Several cases broke this rule:

- A subscriber that threw could stop others from hearing about a write, and left `json()` on the old value.
- An error from a subscriber that reads a `computed()` was swallowed in some cases. It is now thrown to the code that made the write, like any other subscriber error.
- `setState({ key: computed(...) })` returned `null` and notified nobody.
- Replacing a `computed()` did not notify other stores' subscribers, or computeds that read it. Inside `batch()` it notified nobody.
- Inside `batch()`, what a computed's setter wrote reached nobody.
- A subscriber that wrote while a batch was being delivered could leave another one on an older value. Subscribers that take `(state, previous)` now get the state after such a write.
- After `commitBatch()` inside a nested `batch()` that then threw, later writes in the outer batch were never delivered.
- `computed(() => json(store).x)` could stay stale when `history` was attached or after a batch.
- `json()` returned `0` for `-0` next to a nested `computed()`.

If `batch()` ends with a `beginBatch()` still open on the same store, later writes to that store now wait for its `commitBatch()`. Before, some of them were recorded right away and others waited.
