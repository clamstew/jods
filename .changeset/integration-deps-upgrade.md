---
"jods": minor
---

Upgrade optional integration dependencies while keeping broad peer ranges.

- React / React DOM → 19.3.x (peer remains `react >= 16.8`)
- Preact → 11.3.x for development/tests (peer remains `preact >= 10`, so Preact 10 apps keep working)
- Remix (`@remix-run/*`) → 2.17.5 (peer remains `@remix-run/react >= 1`)
- Zod → 4.6.x for development/tests (peer remains `zod >= 3`, so Zod 3 apps keep working)
- Related types and testing libraries updated; TypeScript → 5.9.x with matching `@typescript-eslint`

Behavior notes: Preact 11 defers `useEffect` cleanup until after paint (tests/apps that assert sync cleanup on unmount may need to flush). Zod 4 drops object `.deepPartial()` — use `z.deepPartial(schema)` or Zod's recommended alternatives; `j`/`jod` still forward through Zod's `z` on both majors.
