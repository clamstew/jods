---
"jods": patch
---

`i18n()` unwraps only a real module namespace, matches language tags without regard to case, and falls back to the language name when `Intl` rejects a tag. Before, a lazy bundle with a `default` key, `pt-br` vs `pt-BR`, or `en-INVALID!!!` failed. After, those three cases work.
