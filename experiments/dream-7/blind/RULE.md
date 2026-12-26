# Blind test: do `bind`, `mount` and `saved` help builders who do not know them?

Written on 2026-12-26 at 18:16 UTC, before any builder ran.

- **now**: jods as on `main` today (5.0.4 and #582), with its `AGENTS.d.ts` and `USAGE.md`
- **short**: the same jods, the same engine, plus `jods/web` with `bind(data, "key")`, `mount("#app", view)`, `saved("key", first)` and `listOf(example)`. Its two pages say the same things, are at most as long, and show the short form first
- **Tasks nobody planned these helpers for:** `expenses` (a form with messages), `pocket` (several views, saved), `concert` (two views of one list, moving rows). The API was fixed before I opened them
- 2 builders for each task and version, 12 in all. The prompt is the one in `bench/agents`. Hidden tests, never shown

**The rule, for "take it into 6.x":**

| | |
| --- | --- |
| Yes | At least 10% fewer tokens of code on average of the three tasks, in none of them more, and the hidden tests at most 1 point lower |
| No | Fewer tests by more than 3 points, or less than 5% fewer tokens |
| In between | "Not shown". Then a larger round, or leave it |

Two builders for each cell are few. A yes means "worth a real round before a release", not a claim in public.

Both packages come without `README.md`, and `GUIDE.md` is a copy of `USAGE.md`.
