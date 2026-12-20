---
"jods": patch
---

Apply `jods/history` `throttleMs` so rapid store mutations coalesce into one trailing history entry per window, with accurate diffs and timer cleanup on navigation, `clear()`, and `destroy()`.
