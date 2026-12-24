---
"jods": patch
---

`setState()` in `render()` draws the element again when it changes a value that this `render()` has already read. Before, an element with a `store` or `stores` field could keep the old value on the page. An assignment already worked. As with an assignment, this does not hold for the first `render()` after the element is added to the page.
