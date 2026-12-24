# holes that are functions run alone

Idea B4. render() runs once. `each(list, key, (row, i) => ...)`, `row` and `i` are functions. Needs a tracking store, not write traps.

Correct, with its own board.js. 1,892 B (store and app 913 B). edit 0.12, draw 18.56, select 1.31 (Preact 2.36, 22.40, 1.65). 2,389 B of JS heap per row.
Mistakes the syntax invites, all silent: `${row().label}` without `() =>` never updates; `${row.label}` prints nothing (row is a function); `const { filter } = s` in render is read once; `.map` in place of `each` makes all rows new.
A flush must sort again when a run wakes an older effect: without it a removed row read `shown[i - 1]` once more and threw.
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: Two rows with one key show once. A hole at the top level of a nested template is not followed when it moves. No loop guard. SVG inside a nested template, `ref`, async values, errors in render, cleanup of a whole view, Date/Map in the store, dev messages.
