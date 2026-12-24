---
"jods": minor
---

In development, `jods` and `jods/element` now say in the console when a call would do nothing: an array as the store, `total.value` or `${total}` instead of `total()`, a list of templates from `render()`, a button that reloaded the page, and a few more. Each hint names the right call and appears once.

Published builds do not change. Vite and webpack load the hints in development by themselves; in Node, use `node -C development`.
