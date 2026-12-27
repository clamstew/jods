---
"jods": patch
---

A component no longer redraws when a value changes that only its child read in `build()`, `onconnect()`, or `ondisconnect()`. A subclass `constructor()` body after `super()` is a JavaScript Custom Elements boundary: those reads can still be noted for the parent, so setup reads belong in `build()` or `onconnect()`.
