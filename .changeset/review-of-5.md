---
"jods": patch
---

Small bugs from the review of 5.0.0: `diff()` understands keys such as `toString`, and `NaN` is no change any more. A `set` without a `get` also gets `undefined`.

New messages in development: `onUpdate()` got something that is not a store, and a getter in an object further inside a store.
