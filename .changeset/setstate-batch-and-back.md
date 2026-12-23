---
"jods": major
---

- `setState()` inside `batch()` is now part of the batch. Subscribers used to be called at once, and again when the batch ended.
- `history` `back()`, `forward()` and `travelTo()` remove keys that the entry does not have. They used to stay in the store.
- `setState(null)` and `setState(undefined)` do nothing instead of throwing.
