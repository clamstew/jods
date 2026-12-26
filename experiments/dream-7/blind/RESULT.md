# Result: no

Written on 2026-12-26, after the 12 builders. The rule is in `RULE.md`, from before.

**`bind`, `mount` and `saved` saved 2.6% of the code. The rule says "no" below 5%.**

| Average of 2 builders | jods today: lines, tokens | with the short form: lines, tokens | |
| --- | ---: | ---: | ---: |
| expenses, a form with messages | 270, 3,379 | 309, 3,314 | -1.9% |
| pocket, several views, saved | 237, 2,782 | 226, 2,693 | -3.2% |
| concert, two views of one list | 216, 2,625 | 223, 2,551 | -2.8% |
| Hidden tests | 102 of 102 | 102 of 102 | |
| All tokens of a builder | 120,400 | 114,800 | -4.6% |

- **I had measured 25% on my own apps.** I knew the helpers and the tests, and two of my three apps are made of what the helpers do
- The builders used them: `bind` 3 to 8 times, and no app with the short form has a class
- **Why so little: these apps are mostly their own rules.** By simple counting (`where.mjs`):

| Part of the code, in tokens | jods today | short form |
| --- | ---: | ---: |
| Rules of the app: what is right, parsing, moving, sending, addresses | 69% | 69% |
| HTML text | 15% | 14% |
| Fields: show the value, take what is typed | 5% | 3% |
| Other handlers and values in templates | 5% | 7% |
| Stores, saving, types, imports | 6% | 7% |

So even a perfect syntax could take away about a tenth. More has to come from ready parts for the rules, or from nowhere.

What it does not show: other models (this was one small one), larger apps, changes to an app, and how easy the code is to review. Two builders for each cell are few.
