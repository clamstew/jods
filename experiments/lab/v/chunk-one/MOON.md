# many new rows made together

Idea B8. one: a clone per row, one insert. clone: clones of a chunk of 100 rows. html: one string with the values in it, one innerHTML.

All correct with BULK=1 (chunk-clone only 60 programs, it is slow with lists of 1). one 1,946 B, clone 1,949 B, html 2,234 B. draw 11.00, 16.94, 21.57 (Preact 21.42). The bigger chunk and the string were both slower than a clone per row; the one insert is what may help (tiny was not in this run).
Time is script ms on a busy machine (4 rounds, load above 10), with Preact in the same run: compare only within one line.

Missing: Only for an empty list and rows with one root. Why the chunk is slower was not looked into. Everything missing in tiny.
