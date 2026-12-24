# JSX without a virtual DOM, in two ways

Idea B7. jsx: elements are made at once, function children run alone (idea 4 in JSX). jsx-morph: plain render() makes real elements each time and the page is changed to match.

Both correct, with their own board.js. jsx 1,580 B; edit 0.12, draw 24.52, select 1.52. jsx-morph 1,077 B, the smallest here; edit 18.72, draw 7.04, select 16.93 (Preact 2.36, 22.40, 1.65).
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: jsx() runs children first, so it cannot know it is inside <svg>. Events are `on` properties in jsx-morph. The repo tsconfig wins over esbuild options, so the file needs a pragma. No types. SVG inside a nested template, `ref`, async values, errors in render, cleanup of a whole view, Date/Map in the store, dev messages.
