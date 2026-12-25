---
"jods": major
---

`jods/react` now requires React `>=18.0.0` (dropping React 16.8 and 17). `useJods` uses `useSyncExternalStore` with SSR `getServerSnapshot`, and both `jods/react` and `jods/preact` accept an optional `selector` / `isEqual` so components can skip re-renders on unrelated store updates, including after in-place nested mutations.
