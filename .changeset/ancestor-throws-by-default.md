---
"jods": minor
---

`ancestor()` now throws when no ancestor matches. For a class target the message is like `<x-tab> must be inside <x-tabs>`. For a selector it is like `<x-foo> has no ancestor matching "div.wrap"`. Pass `{ optional: true }` to get `null`, as before.
