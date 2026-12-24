---
"jods": minor
---

`@submit` in `jods/html` no longer reloads the page when it is on a form without `action` and `method`: jods calls `preventDefault()` for you, before your handler runs. So `event.defaultPrevented` is already `true` in your handler and in those of parents. Forms and buttons that say where or how to send work as before. To get the reload back, write `action=""`.
