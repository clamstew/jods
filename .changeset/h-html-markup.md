---
"jods": minor
---

Add optional `jods/h` hyperscript (`h(tag, props?, ...children)`) and `jods/html` tagged-template `html` + in-place `render`. Separate entries so unused apps pay 0 bytes on `{ store }` and `jods/element`. `jods/h` is HTML-only; `jods/html` updates drop zones in place, including partial attribute interpolation, properties, boolean attributes, and event listeners.
