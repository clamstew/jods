---
"jods": minor
---

`jods/html`: an event handler in a template needs no type in TypeScript. `@input=${(event) => (form.name = event.target.value)}` works without a cast. Types only, no change to the code.
