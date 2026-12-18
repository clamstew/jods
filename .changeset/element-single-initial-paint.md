---
"jods": patch
---

`JodsElement.connectedCallback` now performs a single initial paint when bound to multiple stores (previously one synchronous paint per store).