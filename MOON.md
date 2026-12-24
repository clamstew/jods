# components: one part that grows in five steps, in four forms

**Idea.** What does a short form save, and what happens when a part that only shows something later needs state, an event listener or a method? See #371. On the small core of `claude/moon-edit-core`.

**Run:** `cd experiments/components && node run.mjs <folder with node_modules/gpt-tokenizer>`. It needs esbuild and playwright-core in `/tmp/jods-bench`, or in the folder `LAB_MODULES`.

`steps.mjs` has the code of each step. `define.js` has the two helpers. The code is written by the author of the test, not by fresh agents.
