---
"jods": minor
---

`useJods` in `jods/react` now uses `useSyncExternalStore` (with SSR `getServerSnapshot`) and accepts an optional `selector` / `isEqual` to skip re-renders on unrelated store updates. `jods/preact` gets the same optional `selector` / `isEqual` API. Snippet-only callers stay backwards-compatible.
