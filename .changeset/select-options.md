---
"jods": patch
---

Two repairs in `jods/html`:

- `<select value=${s.city}>` shows and sends the city of the store when its options change in the same render, for example after another country was chosen. Before, it was the first option, because the browser chooses that one itself when the old one goes away. What a person has chosen still stays when something else is rendered.
- A list that is used without `.map()`, `` html`<p>${s.tags}</p>` ``, shows what `push()` added.
