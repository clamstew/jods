# Backward: first the apps we wish for, then the smallest library that runs them

## 1. The idea

I wrote the counter and the three apps before any library code (`wish/`, not one line changed since), and asked of each line of today's apps: does it say something about this app, or is it plumbing? Then I built the smallest library that takes the plumbing over. An app is plain data, plain functions and JSX:
```tsx
const trip = saved("packing-list", { items: listOf({ id: "", name: "", packed: false }) });
const steps = history(trip);
// …
<input aria-label="Name" bind={() => item.name} />
<button onClick={() => move(trip.items, item, -1)}>Up</button>
<button disabled={!steps.canUndo} onClick={steps.undo}>Undo</button>
```

Three decisions do most of it:
- **Nobody tracks who reads what.** After a change, once per microtask, everything that shows or keeps data looks again: undo, saving, searches, then the page. No subscriptions, no `computed`, no components with a life. A component is a function, and `total()` or `Date.now()` in the page is always right
- **A field is bound with `bind={() => item.name}`.** The function reads one property, and that is where typing goes. All typing until the field is left is one step for undo. This replaces the input handler, the draft and the save on blur
- **An example is the type and the check.** `listOf({ id: "", name: "", packed: false })` gives TypeScript the type, checks what was saved, and fills in fields that a newer version of the app has added

## 2. What would have proved it wrong (written first, `wish/PROOF-AGAINST.md`)

| Test | Result |
| --- | --- |
| More than 370 lines or 4,000 tokens | No: 265 and 2,937 |
| More than 16,011 B of JavaScript | No: 13,920 |
| A column of the table more than 20% slower than Preact | Not in the last run: the worst is 5%. In the run before, adding rows was 21% slower, and my first version was 45% slower in swap |
| An app that nobody planned needs a change in the library, or most of its plumbing stays, or more lines than today's best | **Half.** No new call was needed, but I had to repair two bugs. In a form with messages most of the plumbing stays |
| A wrong call that says nothing, and I cannot make it loud | **Yes, three.** See part 5 |
| A helper without three other kinds of apps | No, see the table in part 4 |

## 3. The numbers

| Three apps together | Tests | Lines | Tokens | JavaScript, gzip |
| --- | ---: | ---: | ---: | ---: |
| **backward** | 51/51 | **265** | **2,937** | **13,920 B** |
| the same apps, drawn by Preact 11 (`on-preact/`) | 51/51 | 265 | 2,937 | 22,644 B |
| lit-html, plain objects | 51/51 | 463 | 4,813 | 16,011 B |
| jods 5.0.5 | 51/51 | 441 | 4,824 | 35,577 B |
| Preact with signals | 51/51 | 502 | 4,998 | 29,023 B |

The counter has 9 lines and 97 tokens. The wish had 242 lines for the three apps, formatted in the same way. The whole library is 5.0 kB, the counter with it 3.1 kB.

| 1,000 rows, ms, same run on a busy machine (4 times slower than the README) | create | edit | tenth | select | swap | reverse | remove | add | kB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| backward | 117.5 | 13.5 | 61.2 | 2.7 | 12.8 | 132.9 | 16.2 | 163.7 | 962 |
| Preact | 136.6 | 14.6 | 64.6 | 5.1 | 14.4 | 127.3 | 15.5 | 162.3 | 1306 |
| jods main | 127.8 | 12.6 | 59.5 | 2.5 | 16.8 | 117.8 | 24.8 | 192.7 | 826 |

**Apps that nobody planned for.** I read these tasks after the API was fixed ("camp" before it, so it counts less). The lit-html versions are mine, with the same logic. jods is `bench/agents/solutions`, formatted in the same way:

| App | Tests | backward | lit-html | jods, by hand | backward with `checks` (round 2) |
| --- | ---: | ---: | ---: | ---: | ---: |
| expenses: lines, tokens | 16/16 | 161, 1,913 | 190, 2,186 | 181, 2,103 | 135, 1,699 |
| bikes: lines, tokens | 19/19 | 151, 1,673 | 161, 1,879 | | |
| camp: lines, tokens | 18/18 | 229, 2,131 | | | 193, 1,924 |

**So the honest gain is 11 to 13% of the tokens on apps that nobody planned for, not the 39% of the three apps.** The three apps have undo, saving and search, where a library can take over most. Part of the 39% can also be style: only for the unplanned apps did I write both sides.

## 4. What got better, what got worse

Better:
- Drafts, `static props`, `validate`, busy/error/result, debounce, abort, "is this answer still wanted" and the input handlers are gone from the apps
- Undo leaves alone what another tab has added. lit-html with snapshots takes it away (I read that in its code). 600 random programs of undo and 60 with two tabs agree with a model (`tests/merge.mjs`)
- 25 wrong calls throw and most name the right one (`tests/view.mjs`): `value` without `onInput`, a list without keys, `state()` in a view, a `Map` in state
- My two lit-html versions had two bugs that the library takes care of: a `<select>` got its value before its options (6 tests failed until I repaired it), and an uncaught error because blur came while drawing

Worse:
- JSX needs a bundler. jods and lit-html run from a CDN without one
- Each change draws the whole page. Only the script, for one edit: 3.6 ms with 1,000 rows and 27.5 ms with 10,000. jods needs 2.1 and 31.2, lit-html 0.5 and 3.0. So lit-html is the faster way to draw everything
- `bind` looks at what the function reads. That is easy to read, but I know no other library that does it, so agents have not seen it

| Helper | Three other kinds of apps |
| --- | --- |
| `saved`, `listOf` | settings, a shopping cart, drafts of a text |
| `history` | drawing, a form builder, a price list |
| `query`, `action`, `fetchJson` | a dashboard, a chat, any page with a server |
| `move`, `remove` | a playlist, slides, a kanban board |
| `focus`, `bind` | a login, a dialog, a table that can be edited |
| `checks` (round 2) | a sign-up, a checkout, settings |

What I had to change in the wish: `bind={item.name}` needs `() =>` (only a compiler can do without). `items.move()` became `move(items, …)`, so that a list stays a plain array. Rows need a `key`, and a missing one is an error. `query` takes its key as a function and gives the signal by hand.

Bugs that the unplanned apps found: an `onInput` next to `bind` saw the old state, and `key={0}` was the same as "first place". The random tests had not found them.

## 5. What is missing

Silent today (`tests/gaps.mjs` shows them): changing the plain object after `items.push(item)`; an empty number field writes `null` also into a property that TypeScript calls `number`; a changed plain variable draws nothing. I know no repair for the first and the third without a compiler.

| Missing | Cost, my guess |
| --- | ---: |
| Text for the server (SSR), and taking over its page | 500 B + 300 B |
| State of one row, such as "is open": today it goes into the data or a second state | 100 B |
| Drawing only the rows that changed, for more than about 5,000 rows | 400 B |
| Checkboxes for a list, dates and `<select multiple>` with `bind` | 150 B |

When two tabs edit the same text, the later one wins. If the storage is full, the page goes on and warns in the console. Damaged data stays under `<key>:damaged`.

## 6. What to take

- **6.x now:** `bind`: a field, both ways, and all typing until it is left is one undo step. I think it saves the most
- **6.x now:** one handler is one undo step (no `batch` needed), and undo that leaves other tabs alone
- **6.x now:** `listOf(example)` in place of `validate`, with new fields filled in. And `query`/`action` as an entry of its own, and errors for `disabled=${fn}` and for `.value` without a handler
- **7.0:** draw everything after a change, without tracking. It makes `computed`, `subscribe` and tracking unnecessary. Test it with large pages first
- **7.0:** JSX as a choice next to `html`, drawn by Preact. Do not build another way of drawing: mine saves bytes and nothing else
- **7.0, after a test with blind agents:** `checks` for messages at fields
- **Never:** functions on lists (`items.move()`), and a clock helper: `setInterval(redraw, 200)` is enough

## 7. The strongest arguments against it

1. It is fitted. On apps that nobody planned for it saves 11 to 13% of the tokens against lit-html. For that, people learn 14 new names that no model has seen in training
2. "Draw everything" is only fast because pages are small. An app that grows gets slower with each part of the page, and there is no `memo` to reach for
3. The value is in the helpers, not in my way of drawing. I tested it: `on-preact/` draws all six apps with Preact 11, without one changed line, and passes all 104 tests. It costs 2.9 kB per page and brings server rendering, tools and a JSX that agents know

## 8. What I did not check

- Agents that do not know the library. The author wrote all apps here, so lines and tokens are the best case
- Firefox and Safari (`moveBefore` is missing there, the way around it is only tested in jsdom), screen readers, input methods for Chinese or Japanese
- Speed on a quiet machine: 8 agents shared 4 cores. Compare only within one run
- An app of more than 230 lines, and a year of changes to one
