---
"jods": patch
---

Detect `diff()` cycles for any property name, compare shared non-cyclic references on each path, and prune deleted-key tombstones when no subscriber still holds them. `json()` also skips deleted-key tombstones.
