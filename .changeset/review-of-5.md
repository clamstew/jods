---
"jods": patch
---

- `jods/persist/local` does not freeze a store with many keys any more. When another tab, or the last visit, had changed 10,000 values, the page did not answer for up to a minute. Now it takes less than 0.1 s. This was slow in 4.x too
- What a `set` writes further inside is heard: `json()` kept the old value, and subscribers did not run. A `set` without a `get` also gets `undefined`
- `json()` reads a proxy of your own through that proxy again, and `json(NaN)` does not throw
- `diff()` understands keys such as `toString`, and `NaN` is no change any more

In development, `onUpdate()` says when it got something that is not a store.
