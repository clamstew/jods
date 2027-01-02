---
"jods": patch
---

If reading `<key>.backup` throws, `persist()` reports that and keeps loading the other saved lines. A damaged storage event does not throw.
