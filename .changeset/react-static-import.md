---
"jods": patch
---

Fix `useJods` and the Remix and React Router hooks throwing "React is required but could not be loaded" in Vite 5-7 production builds and in Node ESM server rendering. These entries now import React statically instead of calling `require("react")` at runtime.
