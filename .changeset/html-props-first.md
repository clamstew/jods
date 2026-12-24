---
"jods": major
---

`jods/html`: a component in a template has its attributes and properties before it is added to the page. A `JodsElement` child renders once when it appears, with its props. It used to render first with its defaults, then again.

**Breaking:** custom elements in a template are created before they are connected, and `connectedCallback()` runs after their values are set.
