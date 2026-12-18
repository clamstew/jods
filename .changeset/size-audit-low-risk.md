---
"jods": patch
---

Low-risk bundle size wins from the size audit:

- Externalize Remix (`@remix-run/react`, `@remix-run/node`) and Zod from published bundles (already optional peerDependencies)
- Minify published ESM with esbuild (`minify: "esbuild"`)
- Gate history debug on `NODE_ENV` and use empty `Symbol()` descriptions
- Safer production strip of `debug.*` call sites (parent-aware AST removal; no string-literal corruption)
