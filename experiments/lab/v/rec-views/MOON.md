# Batch C, idea 10: derived data that follows the records

`node v/rec-views/test.mjs`. No `lib.js`.

Idea: count, sum and a filtered, sorted list take the old row out and put the new row in, found by binary search. They never look at the other rows.
Result: 764 B, 1,270 B with diff. 40,000 random changes: right. 10,000 rows, one number changes: 0.02 ms instead of 6.9 ms over plain rows. The same work as a jods `computed`: about 360 ms on a busy machine, nearly all of it in reading 10,000 rows through proxies and sorting them.
Learned: the gain is only there when the store itself knows the record. When a diff has to find it first it takes 24 ms, more than the plain work. So this idea needs a store that writes records down as they happen (batch A), not snapshots.
jods' `computed` is smart here: a change to `n` of a row that the filter left out does not run it (0.07 ms), because that `n` was never read.
Sums of fractions drift: 0.1 + 0.2, then 0.1 taken away, gives 0.20000000000000004.
Missing: joins, groups, min and max, average, a `where` that depends on other state (such as the filter button: all rows again), the list in its own order without a sort key, a view that tells a page what moved.
