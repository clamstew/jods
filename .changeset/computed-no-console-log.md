---
"jods": patch
---

Remove stray `console.log` from `computed` dirty-flag updates and tighten the getter's global-`this` check so production builds stay free of debug output (aligned with `vite.strip-debug.js`).
