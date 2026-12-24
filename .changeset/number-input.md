---
"jods": patch
---

`jods/html`: typing into `<input type="number" .value=${form.age}>` keeps what was typed. `-0.5` became `0.5`, `1e5` became `5` and `.5` became `0.5`, because a number field has no value yet at `-` or `1e`, and the next draw cleared it. A change from other code still shows.
