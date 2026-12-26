# Blind test 2: does a ready part for forms help builders who do not know it?

Written on 2026-12-26 at 18:45 UTC, before any builder ran.

The first test said: shorter syntax saves 2.6%, because 69% of an app are its own rules. Each builder of the expense claim wrote the same machinery again: which field was left, which message shows, the first wrong field, messages of the server, sending once. So here is a tested part for exactly that, `jods/form`.

- **now**: jods as on `main` today, as in test 1
- **parts**: the same jods with the short form of test 1 and `jods/form`. The guide is not longer than the one of "now"
- **Tasks:** `expenses` (I knew it when I made the part, so it counts as the best case), `camp` (a form with four steps, I had read its first half), `orders` (a basket with a small form, the part can help only a little)
- 2 builders for each task and version. The two "now" builders of `expenses` are those of test 1. The same model and prompt as in test 1. Hidden tests, never shown

**The rule, for "worth building as an extra entry in 5.x":**

| | |
| --- | --- |
| Yes | At least 15% fewer tokens of code on average of the three tasks, in none of them more, and the hidden tests at most 1 point lower |
| No | Fewer tests by more than 3 points, or less than 10% fewer tokens |
| In between | "Not shown" |

My own expense claim with the part has 101 lines and 1,485 tokens, and passes 16 of 16. In test 1, my own numbers were ten times too good.
