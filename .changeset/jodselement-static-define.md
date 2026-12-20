---
"jods": minor
---

Add `JodsElement.define(tag)`, a static method that registers a custom element tag and returns the subclass constructor. It no-ops when the tag is already registered or when `customElements` is missing, so it is safe for HMR and SSR.
