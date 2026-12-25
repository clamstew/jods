---
"jods": patch
---

- `jods/persist/local` does not freeze a store with many keys any more. When another tab, or the last visit, had changed 10,000 values, the page did not answer for up to a minute. Now it takes less than 0.1 s. This was slow in 4.x too
- `json()` reads a proxy of your own that is inside a store through that proxy again. 5.0.1 went around it. It still does for a proxy around a store or a part of one, so do not hide fields that way
- A `set` without a `get` also gets `undefined`
- `json(NaN)` and `diff(NaN, 1)` do not throw. `diff()` understands keys such as `toString`, and `NaN` is no change any more

In development, `onUpdate()` says when it got something that is not a store.
