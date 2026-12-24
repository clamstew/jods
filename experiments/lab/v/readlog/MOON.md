# readlog: nothing subscribes, compare what was read

**Idea.** While a drawing runs, each read is written into a list: object, key, value. After a write, in a microtask, each drawing compares its list with the objects. A different value means: draw again. Nothing is subscribed, so nothing can leak, and there is nothing to clean up. A value that went back to what it was does not draw.

`rows.map(row => html...)` is the ordinary `map`, but on a store's list (also after `filter`, `slice`, ...) each row gets its own list of reads. If only reads of a row changed, only that row is drawn again. If anything around the rows changed, everything is drawn again, as today. So a value destructured outside the rows is never stale, and there is no `each()` and no `memo`.

**Run.** `node lab.mjs all readlog,jods,preact-memo`

**Missing.** Components with props, batch, errors in render, server HTML, focus rules for Safari, caret in inputs, dev warnings, holes in comments and textareas.

**Not safe.** A row function that changes something outside itself (`total += row.price`, `last = row.day`) is wrong when it runs alone.
