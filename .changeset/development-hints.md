---
"jods": minor
---

In development, `jods` and `jods/element` now say in the console when a call would do nothing: an array as the store, a `Map` changed in place, `json(store)` in a `render()` that does not follow it, `${total}` instead of `${total()}`, a button that reloads the page, and a few more. Each hint names the right call and appears once.

Published builds do not change. Vite and webpack load the hints in development by themselves; in Node, use `node -C development`.
