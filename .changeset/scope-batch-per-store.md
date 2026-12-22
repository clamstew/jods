---
"jods": patch
---

Scope batch frames per store and unwind only the throwing batch so nested or sibling batches stay intact. Completed batches also drop their store from the open-queue list, and a throwing subscriber restores the writing-store context.
