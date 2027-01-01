---
"jods": patch
---

Speed up clearing lists to empty in `jods/html` and `jods/list` by clearing dedicated list parents in one DOM operation instead of removing each row individually.
