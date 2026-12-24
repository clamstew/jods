# Copy it in, do not install it

105 lines an agent can read and own: store (22), html (70), mount (9). Any write draws every mounted view again, once, in a microtask.

- Table app: 1,844 B gzip (jods: 10,110). 250 random programs correct, rows keep their nodes.
- It passes 102 of the 173 tests of jods/html (`api/vitest.own.mjs`). The other 71 are what the library is for:
  caret in a field that changes while someone types (20), focus when rows move (12), a render inside a render (about 10), SVG (6),
  an app's own DOM nodes as values (about 8), listener on and off, a submit that reloads the page, clear error messages.
- Not there at all: elements, props, subscribe, computed, batch, undo, saving, types, a list in a frozen object, stores in stores.
- Slow by design: any write to any store draws every mounted view (250 forgotten views made the check hang; it now skips roots that are not in the page). a write to one field compares every value on the page. A swap of two rows moves all rows between them.
- No fix ever arrives: a bug found here stays in every copy.
