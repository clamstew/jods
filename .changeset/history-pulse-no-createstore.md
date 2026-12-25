---
"jods": major
---

`jods/history` no longer uses `createStore({ n: 0 })` or `computed()` for `canUndo` / `canRedo` / `currentIndex`. A tiny pulse cell keeps the same reactivity for `computed()`, `onUpdate`, and `JodsElement.render()`. Standalone `jods/history` drops about 2.03 kB gzip; `{ store } + history` drops about 316 B gzip.
