---
"jods": patch
---

In development, `JodsElement` warns when `render()` returns a list of `html` templates. Such a list showed as `[object Object]`, without a word. Return `` html`${list}` `` instead.
