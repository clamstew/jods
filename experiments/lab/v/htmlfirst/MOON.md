# <template> elements in the page, no templates in JavaScript

Idea B9. `{row.label}` holes, `each="row, i in list" key="row.id"`, `if="..."`. Expressions are functions made at run time.

Correct, with its own board.js. 1,581 B including the html. edit 1.33, draw 26.29, select 1.44 (Preact 2.36, 22.40, 1.65).
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: Needs `unsafe-eval` in a page with a content security policy. A misspelt name is an error only when drawn, with no line. No type checks. `.innerHTML` arrives in lower case. No else. A `total` getter runs again for every row that reads it. SVG inside a nested template, `ref`, async values, errors in render, cleanup of a whole view, Date/Map in the store, dev messages.
