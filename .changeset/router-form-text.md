---
"jods": patch
---

Forms from `useJods()` and `useJodsForm()` in `jods/remix` and `jods/react-router` keep what people typed, and the focus, when the page renders again. Before, every render made new, empty inputs.

After a send that worked, the form is empty again, as before. The text stays if the answer has an error in `error` or `errors`, or if somebody typed something new while the form was being sent.
