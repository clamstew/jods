---
"jods": patch
---

Emit published declaration files with explicit `.js` / `.cjs` extensions so TypeScript `moduleResolution: "node16"` and `"nodenext"` can import every `jods` subpath from ESM and CJS consumers.
