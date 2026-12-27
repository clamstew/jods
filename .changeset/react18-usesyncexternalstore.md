---
"jods": major
---

`jods/react` now requires React `>=18.0.0` (dropping React 16.8 and 17). `useJods` uses `useSyncExternalStore` from `"react"` with SSR `getServerSnapshot`, and accepts an optional `selector` / `isEqual` so components can skip re-renders on unrelated store updates, including after in-place nested mutations.
