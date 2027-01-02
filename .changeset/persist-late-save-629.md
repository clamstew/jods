---
"jods": patch
---

After the Back button, leaving the page during the 200 ms look now loads a late save before a waiting write is saved. `jods/persist/session` keeps a later edit when the same key changed, and `debounceMs: 0` calls `onSave` once after that look. `jods/persist/indexeddb` and the full `jods/persist` keep a late save when someone types during those 200 ms.
