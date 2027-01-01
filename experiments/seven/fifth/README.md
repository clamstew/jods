# Round five of the reviews, January 1, 2027: not worked in yet

Three patches with repairs and their tests, each on top of `12212740f`. They are here so that they are not lost. **Not finished, and not reviewed:** the reviewers were stopped in the middle, and two of them repaired the same line (`sort()`) in their own way. Do not merge this branch. What is right goes into `claude/seven`, one by one, and then this branch can go.

| File | What |
| --- | --- |
| `app.diff` | A large app from the docs: number fields while somebody types, rows in `sort()` |
| `templates.diff` | All that draws, next to lit-html: a page that the browser translated, dates of Temporal, fields named `matches` |
| `store.diff` | The store next to a model: `sort()`, `indexOf()`, `json()` of a computed value, long chains of computed values |
