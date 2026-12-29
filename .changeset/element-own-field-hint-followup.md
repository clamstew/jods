---
"jods": patch
---

The development warning for own class fields on `JodsElement` now says that in-place changes to an array or object are not reactive, and that the warning only detects assignments to the field itself. It skips same-value writes and non-writable fields, tells two classes with the same name apart, and still warns when a later write follows a re-render before the first check. Published production builds are unchanged.
