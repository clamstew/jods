---
"jods": patch
---

`aria-expanded=${false}` now writes `aria-expanded="false"`, and `aria-pressed=${true}` writes `aria-pressed="true"`. `jods/html` and `jods/h` used the HTML boolean rule, so `false` removed the attribute and `true` set an empty text. Screen readers then missed the state. `null` and `undefined` still remove an `aria-` attribute. Other attributes keep the HTML rule: `false` removes them, and `true` sets `""`.
