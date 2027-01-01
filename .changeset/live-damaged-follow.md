---
"jods": patch
---

A saved `jods/live` line with a bad `done` list, or with `{}`, is backed up and reported. `onError` hears an Error, and a throw from `onError` does not stop the other saved lines.
