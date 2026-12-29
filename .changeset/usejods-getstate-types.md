---
"jods": patch
---

`useJods()` from `jods/react` and `jods/preact` types the value it returns with `getState()`, so `state.getState()` type-checks. Remix and React Router use the same `jods/react` hook.

`keyof typeof state` now includes `getState` and `subscribe`. Assigning the result, or a spread of it, to `Record<string, unknown>` or a JSON type can fail. Workaround: `const plain: T = useJods(s)`. Then `plain` and `{ ...plain }` assign as before. Use `keyof T` instead of `keyof typeof state`.
