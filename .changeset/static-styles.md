---
"jods": minor
---

New in `jods/element`: `static styles` for elements with `static shadow = true`. Give it CSS text, a stylesheet, or a list of them. All elements share one stylesheet for the same text, and you no longer need a `build()` for it.

If a component of yours already has a `static styles` for something else, rename it: jods now reads that name.
