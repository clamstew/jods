---
"jods": patch
---

Speed up keyed list reconciliation in `jods/html` and `jods/list` by adding a 4-pointer head/tail cross-swap, zero-copy `flat()` for Result arrays, and in-order and 2-node swap fast paths in `reconcileList()`.
