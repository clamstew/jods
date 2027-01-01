---
"jods": patch
---

Two repairs in `jods/html`:

- `.innerHTML=${article.html}` leaves the elements alone when the text is the same as in the last render. Before, it made all of them new at every render if the browser writes the text a little differently, for example `'` for `&#39;`, and a selection was gone. The same with `.src` of a frame, which loaded again.
- A list in the middle of a text, `title="tags: ${s.tags}"`, shows what `push()` added, also in an input.
