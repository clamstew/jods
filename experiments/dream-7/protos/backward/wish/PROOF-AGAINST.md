# Written before any code (26 Dec 2026, 17:16 UTC)

The idea is wrong if one of these happens:

1. The three apps pass 51/51 but need more than 370 lines or more than 4,000 tokens together.
   Then plumbing was not the cost, and lit-html with plain objects (463 lines, 4,813 tokens) stays the bar.
2. The three apps ship more than 16,011 B of JavaScript.
3. In the table with 1,000 rows, one column is more than 20% slower than Preact in the same run.
4. An app that nobody planned for (expenses: I have not read its task yet) needs a change in the library,
   or the library helps with less than half of its plumbing, or it needs more lines than the best app of today.
5. A helper hides a mistake: I can write a wrong call that does nothing and says nothing, and I cannot make it loud.
6. I have to put code into the library for which I cannot name three other kinds of apps.
