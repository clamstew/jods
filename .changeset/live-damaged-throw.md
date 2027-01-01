---
"jods": patch
---

A saved `jods/live` line that throws while it is read or applied is copied to `key.backup` and reported through `onError`. The storage handler does not throw.
