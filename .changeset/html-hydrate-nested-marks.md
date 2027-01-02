---
"jods": patch
---

`jods/html/hydrate` keeps the marks of an outer pass when a setter hydrates another root in the middle of it, so an app node is not taken for a static element. A Symbol used as text still shows as `Symbol(description)` instead of throwing.
