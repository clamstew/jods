---
"jods": minor
---

Add optional `jods/element` subpath with a tiny `JodsElement` base class (and `define` helper) for plain Web Components: one-time `build(root)`, optional `static shadow`, subscribe on connect / unsubscribe on disconnect, coalesce renders via `queueMicrotask`. Tree-shaken entry — does not affect `{ store }` size.
