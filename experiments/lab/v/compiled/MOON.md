# html compiled to clone and walk code

Idea B5. plugin.mjs (acorn, own html reader) writes one template, one walk and one update function per call site.

Correct with the plain apps/board.js. 1,247 B: about 670 B for runtime and generated code together, against 1,050 B in tiny. edit 0.51, draw 10.89, select 0.44 (Preact 1.14, 14.13, 1.11). The keyed list is most of what is left.
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: Source maps, TypeScript input, `html` under another name or in helpers from another package, <tbody> must be written, spaces with a line break between tags go away (as in JSX). SVG inside a nested template, `ref`, async values, errors in render, cleanup of a whole view, Date/Map in the store, dev messages.
