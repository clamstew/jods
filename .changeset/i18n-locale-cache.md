---
"jods": patch
---

`i18n()` checks a locale with `Intl` once, and again when the locale changes. Before, every `t()` call built an `Intl.NumberFormat`.
