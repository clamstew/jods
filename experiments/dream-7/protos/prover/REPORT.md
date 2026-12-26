# prover: jods checks the app by itself

## 1. The idea

Nobody writes a test. `npx jods check-app dist` opens the built app in Chromium, uses it like a careless person, and looks after each step whether rules hold that are true for every app. When one breaks, it looks for a shorter list of steps and prints it with the change in the store. Real output for bug P1 (moving without `batch`), only shortened at `…`:

```
✗ UNDO: undo after "click "Up" in row 2 ("Rope")" does not give back the state before: items[1] is gone: {"id":"351f…","name":"Rope","packed":false}
   1. type "a <x-injected>b</x-injected> & c" into "New thing"      store: text: "" → "a <x-injected>…"
   2. click "Add"                   store: items[0] is new: {"id":"e834…","name":"a <x-injected>…
   3. type " Rope " into "New thing"                                store: text: "" → " Rope "
   4. press Enter                   store: items[1] is new: {"id":"351f…","name":"Rope","packed":false}
   5. click "Up" in row 2 ("Rope")  store: items[0].id: "e834…" → "351f…" …
   6. undo, and redo
1 rule broken in 13 seconds.
```

Rules: the page is what a new drawing of the same stores shows; undo gives back the state before; a reload keeps what is saved; two tabs show the same; typed text stays when time passes, an answer comes or another tab changes something; no error, no `undefined`, no dead button, no lost focus; two clicks send once; a late answer does not win; a failed request loses nothing; full or damaged storage breaks nothing; every field has a name.

It has its own clock (a minute takes milliseconds), its own server (the sample API in `vite.config.ts`, which it must be given), and a hook in a copy of jods (`lib/jods`) that lists stores, histories and saved stores. Code: `lib/check-app.mjs`, `world.mjs`, `agent.js`, about 610 long lines.

## 2. What would have proved it wrong (written first, in PREDICTION.md)

| Wrong if | Result |
|---|---|
| fewer than half of the general bugs found | not so: 19 of 22, and 7 of 10 of those I had not seen when I last changed the rules |
| more than one false alarm per correct app | not so: 1 in the 23 apps I tuned with, 2 to 3 in 15 others |
| a check takes longer than 2 minutes | **open**: 10 of 23 took longer, on a machine with 4 to 8 times more work than cores |
| under a third of what the tests find, of bugs others planted | **just on the line**: 8 of 24 of the mistakes in `broken.mjs`, which the tests all find. Of the 36 in `bench/review` 20 |
| no reason for jods to own it: without the hook nearly the same | **it came true**: of 5 found bugs that I ran again without the hook, 1 was missed |

## 3. The numbers

This changes no app, so lines and tokens are those of `base-jods` (441 lines, 4,824 tokens; Preact 502 / 4,998; lit-html 463 / 4,813). The hook adds 35 to 52 bytes gzip to an app.

**My 30 bugs** (written before the tool; each in a `base-jods` app). The tests are the 17 hidden ones per task.

| | Bugs | Tool | Hidden tests | Types | Only tool | Only tests | Neither |
|---|---|---|---|---|---|---|---|
| general | 22 | 19 | 19 | 0 | 2 (P3, P8) | 2 (O9, T5) | 1 (O8) |
| business | 8 | **0** | 8 | 0 | 0 | 8 | 0 |

**These 19 are flattering.** I changed the tool several times after I had seen results: a broken random generator (v2), late answers and equal names (v3), unfinished typing (v3.1), each button once (v3.2). For the 12 general bugs I had seen by then it finds 12 (v2 found 10 of them); for the 10 I had not seen, 7. That is the number to believe. It misses O8 (empty quantity turns into 1), O9 (a product twice) and T5 (a typed name is put back by the next tick). A fix for T5 came after the measurement and is not counted.

**36 bugs of `bench/review`** (6 kinds, 3 in each of 12 apps written by agents with jods, Preact or React): the tool finds **20 (56%)**.

| | Tool | Readers with a small model, jods / Preact / React (of 8 each) |
|---|---|---|
| undo-place, remove-namesake, poll-stops | 18 of 18 | 8 / 8 / 8 each |
| sent-twice | 2 of 6 | 8 / 8 / 5 |
| next-paused, stale-warning (business) | 0 of 12 | 7 / 6 / 5 and 8 / 8 / 8 |

By library: jods 8 of 12, Preact 6 of 12, React 6 of 12. **This is not an advantage of jods.** The two more are both `sent-twice`: in the four other order apps the tool never sent an order (see 4).

**24 mistakes of `bench/agents/broken.mjs`**, drawn at random from 80, in 16 apps I had not tuned with (4 of them are for the same three tasks): the tool finds **8**. I chose the sample before the run. My first way of counting was wrong: a check ended at the first finding, also at one that the correct app has too. So I checked the correct versions, counted only what is new, and ran the 6 that had ended too early again; that turned one miss (B26) into a find. This used v3.3, the numbers above v3.2. One check (B72) never ended and counts as a miss.

**Correct apps**, 23 (11 `base-*`, 12 by agents). One false alarm: `react-orders-1`, "failed once, and then worked", where the page offers "Try again" (my reading of its code). The rest I hold for real:
- Text typed into "Note" while the order is being sent is lost: `base-jods-orders`, `jods-orders-1`, and with other seeds or an earlier version `base-preact-orders` and `base-lit-html-orders`. Reviewers called this a real bug before
- A field without a name for a screen reader: 5 apps
- A second tab overwrites the first: `base-preact-timers`, `base-lit-html-timers`, both `react-timers`. Checked apart with `measure/lost.mjs`: of two timers one is gone. `base-jods-timers` keeps both. The task does not ask for tabs

Before the last freeze there were more false alarms (3 in v2, 2 in v3.0). I removed each after seeing it. In 15 correct apps of the sample, new ones came at once: "Download" does nothing (a download is not noticed), "Move" does nothing (`react-concert`), and one unclear (`react-repairs`, "Open again").

**Time:** median 118 s, longest 197 s, with six checks at once on the loaded machine. With only one other check beside it, `base-jods-packing` took 32 s and 30 CPU seconds. I did not measure the other apps like that.

## 4. Better and worse

Better:
- It finds two of my bugs that all 17 tests miss, and a real one in our own reference app that its tests let pass (the lost "Note")
- The message is a short story with the data, not a stack trace
- Nobody has to write or maintain anything

Worse:
- It knows nothing about what the app is for: 0 of 8 business bugs. An empty result does not mean "correct"
- **It can be silent because it got nowhere.** In 4 of the 6 order apps by agents it never sent an order. In `preact-orders-1` and `preact-orders-2` the search waits 500 and 400 ms and the tool only 350, so it never learned which field is the search (this is my reading, I did not prove it with a fix). In `base-preact-orders` it was luck: of three seeds one got there
- It can hang: the check of `jods-prices` never ended, with B72 and without it. I stopped both. There is no overall time limit

## 5. What is missing, and its cost

- Say what was **not** reached ("Send order was never clicked"), an overall time limit, a wait that adapts to the app: work in the tool, 0 bytes in jods
- The hook: 35 to 52 bytes per app; none, if it were only in a development build (not built)
- Chromium and Playwright on the machine of the user, and a sample server. Without an API to start fresh, all rules about requests are gone

## 6. What to take

- **6.x now:** correct the lost "Note" in our own example, and give agents the list of rules as a checklist for reviews (the effect of that is not measured)
- **7.0:** at most a separate development tool for apps of any library, after it says what it did not reach. Not a reason to choose jods
- **Never:** the hook in the production build, or the sentence "with jods you need no tests"

## 7. The three strongest arguments against it

1. **Reading is better and cheaper.** Agents with a small model that only read the code found 88 to 98% of the bugs in `bench/review`, business bugs too, in about 24 seconds for 0.4 cents. The tool found 56% of the same 36 bugs
2. **It is not about jods.** Of five found bugs that I ran again without the hook, only O7 was lost (T4 was found by another rule, by a difference of one second, which may be luck). Any library could have this tool, and plain stores only make the message nicer
3. **Silence is misleading.** It prints nothing both for a correct app and for one it could not use

## 8. What I did not check

- The hidden tests on the 36 review bugs; the 42 random mutants (built, never run); 56 of the 80 mistakes in `broken.mjs`
- The other 14 found bugs without the hook. Most were found by rules that only look at the page, but I did not run them
- More than one seed, except for two apps; large apps, routes, login, touch, other browsers
- The runs without the hook and the CPU time are from v3.3, the 30 and the 36 bugs from v3.2; I did not run those again with v3.3
- Each bug ran once, with one seed: another seed may give other numbers
- Whether a person or an agent repairs a bug faster with this output
