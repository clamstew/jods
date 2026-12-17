---
"jods": patch
---

Perf: drop unused `makeReactive` from the get trap (dead after nested live-proxy work in #79). Shared-snapshot notify for #69 landed on main via #79; this PR keeps the regression tests and shrinks the `{ store }` import (~4.3 kB → ~3.87 kB gzip). Refs #69.
