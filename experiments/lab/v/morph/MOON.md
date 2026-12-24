# html is a string, a morph step changes the page

Idea B2. Handlers and properties wait in a table, the string holds their number. Events by one listener per type on the document, in the capture phase, walking up.

Correct. 1,379 B. edit 21.11, draw 25.07, select 22.70 (Preact 1.14, 14.13, 1.11): every change writes and parses all rows. Focus, selection and typed text stay (shared/focus.mjs); closures are fresh after each draw.
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: What the browser itself writes as an attribute is lost: an open <details> closes on any redraw (seen). Handlers run before listeners added by hand further down, so stopPropagation differs. `class=${null}` gives an empty class. SVG inside a nested template, `ref`, async values, errors in render, cleanup of a whole view, Date/Map in the store, dev messages.
