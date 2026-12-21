---
"jods": minor
---

Add opt-in `static hydrate = true` on `JodsElement` so connect can keep existing static or server-rendered Light DOM or open Declarative Shadow DOM until the first update. Development builds warn when an open Declarative Shadow DOM root is present without `static shadow = true`.
