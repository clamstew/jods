---
"jods": patch
---

`json()` stays right when its result, or a part of it, is put into a store and changed there. After `form.now = json(form.first)` and `form.now.name = "Bob"`, `json(form.first)` said "Bob" too, so a Reset button did not reset.
