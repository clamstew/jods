---
"jods": patch
---

`setState()` in `render()` draws the element again when it changes a value that this `render()` has already read. Before, an element with a `store` or `stores` field kept the old value on the page. An assignment already worked.
