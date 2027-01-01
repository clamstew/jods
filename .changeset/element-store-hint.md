---
"jods": patch
---

In development, the 6.x `store =` warning fires only when that field holds a jods store that `render()` did not read. A working field named `store` stays quiet. `static hydrate = true` still warns.
