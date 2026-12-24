# no object per hole

Idea B10. A row keeps its last values; a node is found by its path only when its value changed. One listener object per call site.

Correct. 1,834 B, 209 B more than tiny. edit 0.50, draw 6.88, select 0.51 (Preact 1.14, 14.13, 1.11). 336 B of JS heap per row, against 993 tiny, 1,164 Preact, 573 Lit, 2,137 jods; the browser itself adds about 8,000 B per row for every variant.
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: Rows with a hole between other nodes keep a list of nodes, so they save less (the table has none). Everything missing in tiny.
