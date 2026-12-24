---
"jods": patch
---

`jods/persist/local`, `jods/persist/session` and `jods/persist/indexeddb` save a waiting change when the page is hidden, as `jods/persist` already did. A phone can end a hidden page without another event, and the last change was then lost.
