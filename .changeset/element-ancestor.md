---
"jods": minor
---

`jods/element` exports `ancestor(el, match)`. It finds the nearest ancestor by constructor or CSS selector, and it walks through Shadow DOM (`parentNode` or `host`). `closest()` stops at a shadow root.
