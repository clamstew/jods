---
"jods": patch
---

Three repairs in `jods/html`:

- `<select value=${s.city}>` shows and sends the city of the store when its options change in the same render, for example after another country was chosen. Before, it was the first option, because the browser chooses that one itself when the old one goes away. When the store has a city that is not among the options, nothing is chosen, as in the first render.
- What a person has chosen moves with its option. Before, with a list that puts the last choice first, it was the option that is now at the old place.
- A list that is used without `.map()`, `` html`<p>${s.tags}</p>` ``, shows what `push()` added.
