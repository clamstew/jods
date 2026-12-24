# One import path for everything

`import { store, html, JodsElement, history, persist } from "jods"`, tree-shaken.

| gzip | subpaths today | one path | one path, bundler ignores `sideEffects` | published as one flat file (esbuild / Rollup) | no bundler |
| --- | ---: | ---: | ---: | ---: | ---: |
| store only | 5,092 | 5,095 | 8,145 | 8,146 / 5,303 | 21,352 |
| store, html, element | 9,778 | 9,787 | 9,895 | 9,899 / 9,975 | 21,352 |
| and history, persist | 13,516 | 13,529 | 13,542 | 13,524 / 13,609 | 21,352 |

- Yes, the size stays the same (table app 10,109 against 10,110), but only while the package keeps one file per part and `sideEffects: false`.
- Without a bundler it costs double: a CDN import loads all of it.
- `import { store } from "jods"` would crash in Node: `class JodsElement extends HTMLElement` runs on import. It needs a stand-in class on the server.
- One name can mean one thing only: today there are four `persist` and two `render`-like helpers. `persist` here is the localStorage one.
- The blind answers: three of five took `history` and `persist` from "jods", nobody got the path of `html` and the element right for both.
