---
"jods": major
---

- `setState()` inside `batch()` is now part of the batch. Subscribers used to be called at once, and again when the batch ended. It returns `null` there, because nothing has been delivered yet.
- `history` `back()`, `forward()` and `travelTo()` remove keys that the entry does not have. They used to stay in the store. All values change in one step, and then subscribers that read a removed key are told once more that it is gone.
- `setState(null)` and `setState(undefined)` do nothing instead of throwing.
