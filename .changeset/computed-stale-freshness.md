---
"jods": patch
---

Keep computeds fresh mid-batch (recompute on read while signal notify is deferred), update nested array length signals on mutators, and write nested computed assignments through the nested signal so readers and dependents see the new definition.
