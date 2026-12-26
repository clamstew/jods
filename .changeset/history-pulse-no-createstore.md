---
"jods": patch
---

`jods/history` is smaller: about 0.3 kB less in an app that uses it with a store. When a subscriber reads `canUndo` and writes to the store too, that now belongs to the same undo step.
