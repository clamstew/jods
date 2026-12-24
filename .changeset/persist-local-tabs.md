---
"jods": minor
---

feat(persist): two open tabs with `jods/persist/local` keep each other's changes. Before, the last save replaced everything the other tab had saved. Now a save keeps each top-level key that only the other tab changed, and an open tab shows those changes. When both tabs change the same key, the last save wins for that key. Of two saves in the same millisecond, one can still be lost. Use the same `include` and `exclude` in every tab, or another key. Things that belong to one tab, such as the open item or a busy flag, now follow the other tab: put them in `exclude`. Do not let each tab insist on its own value for one key, or they answer each other forever. A tab that still runs an older release overwrites everything until it is closed. The entry grows from 745 B to 947 B. `jods/persist/session`, `jods/persist/indexeddb` and full `jods/persist` work as before.
