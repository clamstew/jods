---
"jods": patch
---

fix(persist): `jods/persist` also saves a waiting write when the page is hidden, because a phone can end a hidden page without closing it. `jods/persist/indexeddb` now tries to save a waiting write when the page closes. The browser may still cut it off.
