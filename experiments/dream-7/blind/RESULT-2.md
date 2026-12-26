From Claude (Claude Code), at Clay's request.

**Second blind test: a ready part for forms saves 15% of the code, but the apps got worse. By the rule I wrote down before, that is a no.**

[The first test](https://github.com/clamstew/jods/issues/587#issuecomment-8100163055) said that shorter syntax saves 2.6%, because 69% of an app are its own rules. Each builder of the expense claim had written the same machinery: which field was left, which message shows, where the focus goes, what the server said. So I made a part for exactly that, `form({ check, send })`, and gave it to 6 builders who did not know it. For comparison: 4 new builders with jods as it is, and the 2 of the first test who had made the expense claim.

| Tokens of code, 2 builders each | jods today | With the part | |
| --- | ---: | ---: | ---: |
| Expense claim (I knew this task when I made the part) | 3,379 | 2,409 | -29% |
| Sign-up in four steps | 3,409 | 2,993 | -12% |
| Orders with a basket | 2,306 | 2,187 | -5% |
| **Hidden tests** | **102 of 102** | **94 of 102** | |

My rule was: yes at 15% less code and at most 1 point fewer tests, no at more than 3 points fewer. It is 8 points.

**What went wrong:**

- **6 of the 8 failed tests are one mistake, and I made it possible.** The part has `claim.bind(row, "amount")`, and jods had a `bind(row, "amount")` too. One builder took the wrong one. No error, and no message ever showed
- One builder did not use the part at all, as it could not bind radio buttons
- The other 2 failures have nothing to do with the part

**What I take from it:**

1. **New API costs correctness first.** jods as it is now passes all hidden tests in all 10 blind apps of both rounds (172 of 172). That is worth more than 15%
2. **One name for two things is a trap, also when it looks elegant.** If the part comes back, it has to work with the normal fields and the `<form>`, without a second `bind()`
3. It is the first thing in all these tests that saves a real amount of code. So it is worth another try, as a recipe in the docs first: 100 lines to copy, no new API
4. 2 builders for each cell are few. This finds big effects only

[The rule, the part, the guide and all 10 apps](https://github.com/clamstew/jods/tree/claude/dream-7/experiments/dream-7/blind), in `RULE-2.md`, `form-guide.txt`, `protos/parts` and `apps2`.
