# No build, no npm: attributes in HTML

One `<script src>` (8,907 B gzip) and `x-state`, `x-for`, `x-if`, `x-text`, `:attr`, `.prop`, `@event`. jods store behind it. `board.html` and `table.html` are the whole view, without a line of script.

- Correct (250 programs), 9,221 B gzip for the table app, 45 lines on top of jods' store.
- Board: 323 tokens of HTML against 366 today. A list row knows `$list`, so "the row before me" can be said.
- What cannot be said, or goes wrong:
  - a name for a value used twice (`shown`): the filter is written where it is used, or in script;
  - two statements in one event (`n++; m++`) is a syntax error here, `n++, m++` works;
  - a page with a strict Content-Security-Policy: every expression is text turned into code (`new Function`), so nothing runs;
  - a typo stops all that comes after it on the page; a name the window has (`name`, `status`) shows the wrong thing with no error at all;
  - no types, no editor help inside the quotes; components, props and slots do not exist;
  - before the script runs, the page shows the list's template row.
- Known bug: a row whose own root is an `x-if` loses the nodes behind it when rows move.
