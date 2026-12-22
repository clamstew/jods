---
"jods": minor
---

Add optional `jods/i18n` for store-backed localization: load plain JSON message catalogs per locale, interpolate `{name}` tokens, resolve plurals with `Intl.PluralRules`, and format numbers, currency, dates, relative time, and lists through built-in `Intl` APIs. Opt-in subpath only; the main `jods` entry is unchanged.
