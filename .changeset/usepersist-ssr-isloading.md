---
"jods": patch
---

React `usePersist` now returns `isLoading: true` on the server and on the first browser render, matching Preact. The previous SSR override returned `isLoading: false` on the server only, so `if (isLoading) return <p>Loading...</p>` caused a React hydration mismatch. Apps that want SSR content instead of the loading line can omit `if (isLoading)`.
