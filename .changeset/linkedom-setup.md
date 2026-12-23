---
"jods": patch
---

Components can be tested on `linkedom` with only `document`, `HTMLElement` and `customElements` set as globals. `jods/html` and `jods/h` used to need `Node` and `DocumentFragment` too, and the development build warned about `static props` for no reason. Nodes from another window, such as an iframe, are now treated as nodes instead of text.
