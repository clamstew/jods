---
"jods": patch
---

Forms from `useJods()` and `useJodsForm()` in `jods/remix` and `jods/react-router` keep what people typed, and the focus, when the page renders again. Before, every render made new, empty inputs.

A field therefore also keeps its text after the form was sent. To empty it, give the form a `key` that changes, for example `<actions.addTodo.Form key={stores.items.length}>`.
