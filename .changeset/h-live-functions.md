---
"jods": minor
---

feat(h): one method with `jods/h`. In `render()`, write `h("b", null, () => counter.count)` and only that text changes, so buttons and inputs keep their focus.

A function works as a child, as an attribute, and for a `.prop` that holds text, a number or a boolean, such as `.value`. jods stops it when the element leaves the page. Before, a function as a child or an attribute showed its source code.

Without the function, `render()` still makes every element new. Development builds now warn when that takes the focus from a button or an input.

fix(element): a parent that is rendering no longer tracks what a child's `build()` reads.
