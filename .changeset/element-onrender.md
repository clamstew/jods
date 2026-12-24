---
"jods": minor
---

New in `jods/element`: `onrender()`. It runs after each render, the first one too, when the new elements are in the page. Use it for what depends on the DOM, for example to open a `<dialog>` with `showModal()` when a store value says so.
