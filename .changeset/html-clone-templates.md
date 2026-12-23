---
"jods": patch
---

`jods/html` creates rows about twice as fast: each template is parsed once and cloned. An event listener now stays attached when its handler changes, so it keeps its order among other listeners, and a handler swapped during dispatch receives the current event.
