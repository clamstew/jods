---
"jods": patch
---

If `persist()` cannot copy a damaged saved line, it keeps that line and still saves later changes, including after storage is cleared and when there are many saved keys. A damaged line whose backup write works is dropped on the next save, even when an earlier backup is already there.
