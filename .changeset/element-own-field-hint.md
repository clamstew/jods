---
"jods": patch
---

In development, `jods/element` warns once per class and field when a `JodsElement` writes an own plain field that `render()` read and nothing re-renders. Keep UI state in `state = store({ field: ... })`. For bookkeeping that should not re-render, use `_field` or `#field`. Published production builds are unchanged.
