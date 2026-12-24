---
"jods": patch
---

`jods/sync`: a new key set to `undefined` no longer arrives as `{}` on the other side, where `if (state.error)` was then true. It arrives as in JSON: the key is missing, and in a list the item is `null`. This also works when the other side has an older version.
