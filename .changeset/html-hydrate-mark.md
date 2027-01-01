---
"jods": patch
---

`jods/html/hydrate` keeps an element that was a hole when that element is hydrated into another root, and a `<tr>` hydrated into a `<div>` does not keep a manual `<tbody>`.
