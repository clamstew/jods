---
"jods": patch
---

After the Back button, leaving the page during the 200 ms look now loads a late save before a waiting write is saved. A later edit of the same key stays, and `debounceMs: 0` calls `onSave` once after that look. `jods/persist/indexeddb` and the full `jods/persist` keep a late save when someone types during those 200 ms. Stopping and then clearing storage does not write the data back, including when another persist on the same key has also stopped. A save after stop still lands, unless a key that was stored got cleared. Leaving during the look with nothing typed does not block a later save.
