---
"jods": patch
---

`HtmlValue` event handlers no longer take `[key: string]: any`. Before, `e.preventDefualt()` compiled. After, a handler sees `Event` with keyboard, pointer, custom, drag, input, and submit fields, and a typing mistake is a type error. `e.target.value` still compiles.
