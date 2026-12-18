---
"jods": patch
---

Subscriber notify dedupe: seed trackingCallback `__gen` at subscribe and bump `STORE_GEN` before signal write so key-tracking subscribers fire once per write. Nested `json()` marks multiple dirtied roots when needed so sequential nested writes under different keys are not dropped from the snapshot.
