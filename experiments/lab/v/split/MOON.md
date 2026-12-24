# a plain render() split so each hole runs alone

Idea B6. The plugin turns `filter` from `const { filter } = s` back into `s.filter`, `const total = ...` into a computed value, a keyed `.map` into `each`.

Correct with the plain apps/board.js, destructured closures included. 1,588 B with the tracking store. edit 0.10, draw 15.47, select 1.54 (Preact 2.36, 22.40, 1.65).
Refused at build time: `if`, `let`, early return, defaults and ...rest in a pattern, a returned ?:. 93 of the 104 render() methods in docs and examples have a shape it takes (only the shape was checked; the other 11 hold an `if`).
Changes meaning in silence: a handler that uses `n` after an `await` reads the new `n`, not the one that was drawn.
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: `rows.map(drawRow)` with a named function draws right but makes all rows new. Helpers in other files. SVG inside a nested template, `ref`, async values, errors in render, cleanup of a whole view, Date/Map in the store, dev messages.
