---
"jods": patch
---

`HtmlValue` event handlers see every event in `HTMLElementEventMap`. Before, fields such as `e.deltaY`, `e.touches`, and `e.clipboardData` needed an annotation. After, those fields compile, and a typing mistake is still a type error. `e.target.value` still compiles.
