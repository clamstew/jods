# html-text-holes: a hole is one empty text node

**Idea.** In 4.5 each hole in the content leaves two comments in the page, plus a text node for what it shows. Here a hole is one text node. It shows a text itself. Anything else stands in front of it. A row keeps one object, and no object per hole.

**Run.** `cd experiments/lab && node lab.mjs time jods45,jods,preact-memo` (`jods45/src` is 4.5.0: `mkdir -p v/jods45/src && git archive claude/moon-lab src | tar x -C v/jods45`)

**Result.** 417 of 418 tests of jods/html and jods/element pass. The one that fails wants each row to be connected before the next one is made; here all rows are made first, and then connected together.

**Watch out.** `normalize()` on such a page removes the empty text nodes and breaks the holes. The file is not typed (`@ts-nocheck`).
