---
"jods": minor
---

When a save fails, for example because the storage is full, jods says so.

- `jods/persist/local` has `onError`: `persist(todos, "todos", { onError: () => (page.warning = "Not saved") })`. It runs at each save that fails, and when `migrate` throws.
- Without `onError`, `jods/persist/local` and the full `jods/persist` write the error to the console, once. Before, they said nothing. The full `jods/persist` does the same when loading fails.
