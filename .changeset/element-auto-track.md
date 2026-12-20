---
"jods": minor
---

Auto-track jods store reads in `JodsElement.render()` so elements repaint without declaring `store` or `stores`. Explicit `store` and `stores` stay supported.
