---
"jods": minor
---

`@submit` in `jods/html` no longer reloads the page when the form has no `action`: it calls `preventDefault()` for you. Forms with an `action` or `method="dialog"`, and buttons with their own `formaction`, work as before. To get the reload back, write `action=""`.
