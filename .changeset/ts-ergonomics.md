---
"jods": minor
---

Improve TypeScript inference for `h()`, `JodsElement`, and `store()` computed keys. `h("button")` infers `HTMLButtonElement`, custom elements declared on `HTMLElementTagNameMap` infer their class, `JodsElement.root` is `ShadowRoot | this`, and `store({ doubled: computed(...) })` reads `doubled` as a required readonly value of the computed return type. `StoreData` is exported from `jods` so declaration emit can name the store type. Runtime output is unchanged.
