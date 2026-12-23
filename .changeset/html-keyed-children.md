---
"jods": minor
---

Support `key=${id}` on the first element of a nested `jods/html` template so list rows keep their DOM nodes across reorder, insert, and delete without `jods/list`. The `key` is not written to the DOM. Unkeyed children still reconcile by position.
