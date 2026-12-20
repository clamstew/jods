---
"jods": patch
---

Skip read-only `computed()` keys in `jods/sync` diffs and ignore them when applying patches, including nested objects and array elements. Array deletions now converge with `throttle: 0` instead of echoing a trailing `{}`. Fixes #205.
