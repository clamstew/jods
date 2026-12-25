---
"jods": minor
---

`jods/persist/session` and `jods/persist/indexeddb` say when a save fails, for example because the storage is full. Before, they said nothing, and the changes were gone after a reload.

- Both have `onError`: `persist(filters, "filters", { onError: () => (page.warning = "Not saved") })`. It runs at each save that fails, and when saved data cannot be loaded.
- Without `onError`, the first save that fails goes to the console, and so does data that cannot be loaded.
