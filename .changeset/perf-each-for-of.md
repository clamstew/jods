---
"jods": patch
---

Iterate watcher sets with for-of in engine `each()` instead of `Set.prototype.forEach` to avoid per-flush callback closure allocations.
