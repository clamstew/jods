---
"jods": minor
---

`JodsElement` passes itself to `render()`, so you can write `render({ user, size })` instead of reading each prop from `this`.

If your `render()` already has an optional parameter of its own, such as `render(force = false)`, it now gets the element. Read that value from `this` instead, or move the code to a method with another name and call it from `render()`.
