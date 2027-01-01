---
"jods": patch
---

`i18n()` keeps typed keys when every language is a lazy loader. Before, `Known` became `never` and `t("hello")` failed `tsc --strict`. After, keys come from the loader return types, or `string` when those types are not known.
