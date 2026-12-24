# a small virtual DOM behind html

Idea B3. The browser parser reads the html once per call site; each call builds vnodes; keyed diff.

Correct. 1,386 B. edit 9.19, draw 17.80, select 7.93 (Preact 1.14, 14.13, 1.11). 1,338 B of JS heap per row. No tuning done: every row sets its handler again on each draw.
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: Events are `on` properties: `@focusin` and custom events do nothing, without a message (seen in shared/focus.mjs). Components, hooks. SVG inside a nested template, `ref`, async values, errors in render, cleanup of a whole view, Date/Map in the store, dev messages.
