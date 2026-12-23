---
"jods": major
---

Fix the order of saves in `jods/persist`.

- Stopping persistence saves a waiting write at once. Before, the save ran later, so `clearPersisted()` on logout could be undone.
- **Breaking:** with async storage, what the app writes while the stored value is loading is merged into it and saved. Before, the stored value replaced it. Lists are the exception: items added to the end with `push()` are kept, but after any other change, such as `s.todos = [...s.todos, x]`, the stored list stays. If your app shows placeholder values from a persisted store, await `persist()` first.
- The `timeout` option of `createAPIStorage` now works. A save that never finishes stops blocking the key after 30 seconds.
- With async storage, only one save runs at a time, so an older save can't land last unless it takes over 30 seconds. `clearPersisted()` and a new `persist()` on the same key wait for it.
