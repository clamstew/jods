---
"jods": minor
---

Fix the order of saves in `jods/persist`.

- Stopping persistence saves a waiting write at once. Before, the save ran later, so `clearPersisted()` on logout could be undone.
- With async storage, a value typed while the stored one is loading is kept.
- With async storage, only one save runs at a time, so an older save can't land last. `clearPersisted()` and a new `persist()` on the same key wait for it.
