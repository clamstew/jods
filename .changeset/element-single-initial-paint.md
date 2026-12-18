---
"jods": patch
---

`JodsElement` multi-store connect uses one initial paint, microtask paint coalescing, fine-grained deps on every bound store, and stale-dep pruning (`._clr`) when conditional branches stop being read.
