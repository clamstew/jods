# the smallest complete html engine

Idea B1. Tagged template, compiled once per call site by the browser parser; every child hole is a keyed list, one value is a list of one.

Correct. 1,625 B, of which 573 B are store and app: the engine is about 1,050 B. edit 1.71, draw 10.52, select 1.59 (Preact 1.14, 14.13, 1.11). 993 B of JS heap per row.
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: SVG inside a nested template, `ref`, async values, errors in render, cleanup of a whole view, Date/Map in the store, dev messages. A `>` in an attribute before a hole breaks the parsing. Two holes for one attribute name lose the second.
