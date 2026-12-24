---
"jods": major
---

`jods/html`: a component in a template has its props before its first render. `<user-card .user=${user}>` used to render once without `user`, and then again with it.

**Breaking:** when a template contains a custom element, its values are set before the template goes into the page. So `connectedCallback()` runs after the values are set, and a property that only works in the page, such as `.scrollTop`, has no effect on the first render of such a template. Templates without custom elements work as before.
