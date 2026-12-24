---
"jods": minor
---

`JodsElement` passes itself to `render()`, so you can write `render({ user, size })` instead of reading each prop from `this`.

If your `render()` already has an optional parameter of its own, such as `render(force = false)`, it now gets the element. Rename that method, or read the value from `this`.
