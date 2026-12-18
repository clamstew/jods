---
"jods": minor
---

Add optional `jods/react-router` integration for React Router framework-mode apps (loaders, actions, hydration, fetcher forms).

Mirrors the existing `jods/remix` API against the `react-router` package (`>=7`, developed/tested on 8.x). Remix support is unchanged. Tree-shakeable subpath with matching `exports` / `typesVersions` declaration files.

Also externalize `react-router` and `@remix-run/*` from the Vite lib build so framework peers are not bundled into optional entries, and set TypeScript `moduleResolution` to `bundler` so React Router 8’s `exports`-based types resolve during type-check (consumer `dist/*.d.ts` node16 issues remain #118).
