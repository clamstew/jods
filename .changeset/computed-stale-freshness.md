---
"jods": patch
---

Keep `computed()` values fresh when they are read during `batch()`, including across stores and through array `length`. Preserve nested array signal identities across mutators, notify store subscribers only after index and `length` signals match the mutated array, and keep nested `computed()` replacements notifying once with a fresh value. Also refresh `length` when assigning `undefined` past the end of an array grows it, and refresh computeds and subscribers that read a nested property after it is deleted. When a subscriber throws during an array mutation, `batch()`, or a delete, the other subscribers still run and the first error is then rethrown. On a plain top-level or nested object write, a throw from a subscriber that read the written path skips later subscribers on that same path; global subscribers, and subscribers that only read a nested parent object, still run, and the first error is then rethrown.
