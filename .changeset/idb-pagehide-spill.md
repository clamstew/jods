---
"jods": patch
---

`jods/persist/indexeddb` copies a waiting change to `sessionStorage` when the page hides, and the next page of the same tab takes that copy if IndexedDB did not finish the write. The copy is dropped when something else was saved since. To know that, it saves a number next to the data, under the same key with `.id` at the end.
