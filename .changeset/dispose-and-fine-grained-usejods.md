---
"jods": minor
---

`subscribe()` and `onUpdate()` return a function with `Symbol.dispose`, so `using stop = store.subscribe(...)` unsubscribes at the end of the block.

`useJods` from `jods/react` re-renders only when a value the component read has changed.
