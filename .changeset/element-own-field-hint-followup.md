---
"jods": patch
---

The development warning for own class fields on `JodsElement` now also names in-place changes to an array or object. It skips same-value writes and non-writable fields, and it tells two classes with the same name apart. Published production builds are unchanged.
