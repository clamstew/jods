---
"jods": patch
---

Keep computeds fresh mid-batch via branded `markDirty` (write-time dirty propagation without breaking memoization), preserve nested array signal identities across mutators, defer store subscriber notifies until index/`length` signals match the mutated array, and keep nested `computed()` replacements notifying once with a fresh value.
