---
"jods": minor
---

feat(persist): two open tabs with `jods/persist/local` keep each other's changes. Before, the last save replaced everything the other tab had saved. Now a save keeps each top-level key that only the other tab changed, and an open tab shows those changes. When both tabs change the same key, the last save wins for that key. Of two saves in the same millisecond, one can still be lost. The entry grows from 745 B to 947 B. `jods/persist/session`, `jods/persist/indexeddb` and full `jods/persist` work as before.
