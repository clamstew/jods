---
"jods": minor
---

Let `JodsElement.render()` return a `Node` or `Node[]` so `jods/h` components can mount with `return h(...)`. The paint path uses `replaceChildren` on `this.root`. Returning `undefined` still keeps an imperative `render()`. Returning `null` or `false` clears children. Existing `jods/html` results and `static hydrate = true` stay compatible.
