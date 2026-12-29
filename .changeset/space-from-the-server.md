---
"jods": patch
---

`jods/html/hydrate`: HTML from a server keeps the space next to a value. `<p>${first} ${last}</p>` showed "AdaLovelace" after the first render, and `<b>${name}</b> ${age}` lost its space too. When a value is not the one the server had, the elements around it stay now, with their focus. Next to fixed text, they were made again.
