---
"jods": major
---

`jods/history` no longer creates an internal `createStore({ n: 0 })` for `canUndo` / `canRedo` / `currentIndex` tracking. A tiny pulse cell + `deliver()` keeps the same reactivity for `computed()`, `onUpdate`, and `JodsElement.render()`, while letting standalone `jods/history` tree-shake the Node/Proxy store factory out of the engine graph (about 1.3 kB gzip smaller).
