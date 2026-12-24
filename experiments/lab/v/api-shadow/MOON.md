# HTML that wakes up in a shadow root, state in one script

The server sends `<task-board state="id"><template shadowrootmode="open">...</template></task-board><script type="application/json" id="id">`. The element reads its state there and takes the nodes over.

- 250 random programs correct, never drawn again. `api/shadow-probe.mjs`: made in Node, read by the browser's parser, same nodes, styles there before any script, `</script>` in the state does no harm.
- Client +209 B on `api-wake` (table app 2,546 B gzip), server half 0.6 kB in all.
- The app code is one function `draw(state)`, used on both sides. Nothing else is written twice.
- The state is sent twice, as HTML and as JSON.
- `shadowrootmode` works only in the page's own parser and in `setHTMLUnsafe`: a list of such elements set with `innerHTML` stays empty, and a <style> is repeated in each element.
- A `draw` that expects a field, such as `rows.map`, throws when the script with the state is missing.
- Missing: forms and labels across the shadow edge, elements inside elements, shared state of two elements.
