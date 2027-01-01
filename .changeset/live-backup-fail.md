---
"jods": patch
---

If `persist()` cannot copy a damaged saved line to `<key>.backup`, it reports that through `onError` and does not write over the damaged line on the next change.
