# plain: no tracking at all

## 1. The idea

State is ordinary JavaScript: `let`, objects, arrays, a `Map`, `Date.now()`, `location.hash`. The library never learns what was read. It **looks**: right after each event of a template, and by itself up to 60 times a second after a change, slowing down to 10 times when nothing happens. A look runs the view, compares its values with the last ones, and writes only what differs. Saving, undo, redo and other tabs are one function, `merge(live, from, to)`, on snapshots of plain data.

```ts
import { bind, html, keep, show } from "plain";
const example = { id: "", name: "", packed: false };              // the type, and the check of what was saved
const list = { items: [] as (typeof example)[] };
const saved = keep(list, "packing-list", { undo: true, like: { items: [example] } });

const app = () => html`
  <p>${list.items.filter((item) => !item.packed).length} left, it is ${new Date().toLocaleTimeString()}</p>
  <button disabled=${!saved.canUndo} @click=${saved.undo}>Undo</button>
  ${list.items.map((item) => html`<input key=${item.id} value=${bind(item, "name")} />`)}
`;
show("#app", app);
```

That is the whole API: `html`, `show`, `bind`, `keep`, and for rare cases `draw()` (now, not in 16 ms) and `memo()`.

**When is it drawn without a call?** I tried three answers against 14 sources of change (timer, `await`, fetch, worker, BroadcastChannel, IndexedDB, observer, hash, the time …), `checks/patched.mjs`:

| | Page stays old after |
| --- | ---: |
| Draw only after events of a template | 14 of 14 |
| Also wrap `setTimeout`, promises, `fetch`, `addEventListener` (like zone.js) | 11 of 14: a native `await` cannot be wrapped |
| Look again and again (what I built) | **0**, 100 ms late at most, about 50 on average |

## 2. What would have proved it wrong (written before the build), and what came out

| It is wrong if | Result |
| --- | --- |
| a page at rest needs more than 1% of a core | 0.18% for the counter, 0.35% with 1,000 rows. **10,000 rows: 1.55%, over the limit.** I then capped the looks at 1% of the time: 0.84%, and it looks less often. **The packing app with 3,000 things still rests at 1.46%** |
| a change without a call is seen later than 100 ms, or never | 0 to 100 ms in 12 kinds of source, about 50 on average. Never missed |
| a random test finds lost or doubled things in two tabs with undo and typing | It and one browser check found 5 bugs while I built, all fixed. 870,000 steps are clean now. But of 12 bugs that I planted (`checks/planted.mjs`) it finds 10: the test has holes in what redo goes back to |
| the apps need 463 lines, 16,011 B, or fail a test | 278 lines, 14,371 B, 51 of 51 |
| one change with 1,000 rows takes 1.3 times lit-html | **Yes, for one of eight:** `reverse` of the table, 37 ms against 28, 1.35 times. No for the others |
| 300 components at 60 changes a second need more than 10% of a core | **Not decided.** Quiet run 7.7% (lit-html 7.8%, Preact with signals 8.1%), run with a busy machine 14.3% (14.7%, 14.8%). Script is 0.8 to 1.4%, the rest is the browser, so the limit I wrote says little about the library |

## 3. The numbers

| Three apps together | Lines | Tokens | JavaScript, gzip |
| --- | ---: | ---: | ---: |
| **plain** | **278** | **3,515** | **14,371 B** |
| lit-html with plain objects | 463 | 4,813 | 16,011 B |
| jods 5.0.5 | 441 | 4,824 | 35,577 B |
| Preact with signals | 502 | 4,998 | 29,023 B |

The library alone is 2.9 kB with `html`, `show` and `bind`, and 4.4 kB with `keep`. The counter is 8 lines and 3.0 kB. The three hidden follow-ups ("a year later") pass too, 68 of 68 tests, with 67 more lines (`followup/`).

| 1,000 rows, ms (5 rounds, quiet machine, **earlier build**) | create | edit | tenth | select | swap | reverse | remove | add | memory kB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **plain** | 25.4 | 1.8 | 10.5 | 0.5 | 2.7 | 37.2 | 3.5 | 47.5 | 850 |
| Preact, same run | 31.1 | 3.4 | 12.3 | 2.1 | 4.2 | 28.3 | 3.3 | 48.7 | 1306 |
| jods main, same run | 28.0 | 2.9 | 13.6 | 1.0 | 3.2 | 31.4 | 3.6 | 45.1 | 827 |
| lit-html, another run | 30.2 | 2.1 | 11.2 | 1.2 | 3.4 | 27.6 | 4.1 | 44.8 | 808 |

The final build ran only on a busy machine, times are up to 4 times higher (`result-rows.json`, 5 rounds, no lit-html in it): plain is first in 6 of 8, and last in `reverse` (98 ms, Preact 79, jods main 81) and `add` (144, 104, 136). An earlier run with 9 rounds had the same two weak places.

| Final version, busy machine | 1,000 rows | 10,000 rows |
| --- | ---: | ---: |
| One look, nothing new (lit-html 0.3 and 6.6 ms) | 0.3 ms | 3.2 ms |
| Edit one row, script (lit-html 0.4 and 3.0, jods main 2.7 and 33.6 ms) | 0.3 ms | 2.7 ms |
| At rest, share of a core (lit-html and jods: 0.01%) | 0.35% | 0.84%, with `memo()` per 100 rows 0.23% |

**Typing is the weak place.** One letter in the packing app costs 0.4 ms of script with 20 things (lit-html 0.2, jods 0.4), but 6.3 ms with 1,000 (0.2 and 0.4) and 18.5 ms with 3,000. Before I moved the save behind the letter it was 9.7 and 22.2 ms. The save is only later, not gone: the others save when the field is left. This is the snapshot in `keep` plus the whole view, on each letter.

## 4. What got better, what got worse

Better:
- **A stale page is very rare now**, usually only a late one. What is left: a value forgotten in `memo` (development throws), and a view that throws. No `store()`, no `computed`, no clock in the state, no "why does it not update"
- 40% fewer lines than lit-html. **But most of that is not from "no tracking"**: it comes from `keep` (load, check, save, tabs, undo: about 80 lines in two apps), `bind` (9 fields, no typed text to keep) and functions in place of classes. jods could have those with tracking. What "no tracking" itself saves is a part of the 7 kB per app against jods, the clock, and a page of rules
- Undo takes back only what this tab did, also when another tab changed the list meanwhile. Redo brings back exactly what undo took

Worse:
- A page at rest is never at rest: 10 wake-ups a second. I measured processor time, not battery
- An answer from the server is on the page up to 100 ms late, with 10,000 rows up to 160 ms. The wait is never set longer than 500 ms, but Chrome slows timers in a hidden tab, and I did not test that
- Everything in a view runs at least 10 times a second. A slow one needs `memo([what it shows], view)`. A value forgotten there would be a silent stale part, so development runs it anyway and throws
- A letter is on the page first and saved a moment later. A reload in the same moment lost 0 of 20 letters (`checks/leave.mjs`), a crash of the tab could lose the last one
- An undo step is "what changed between two looks", not what the author meant. Changes by a timer in kept data become steps too

## 5. What is missing (guessed, gzip)

- Drawing on the server and taking over the page: 0.8 kB. More places to save than localStorage: 0.3 kB. `Date`, `Map` and `Set` in `keep` (today they throw): 0.2 kB
- Named undo steps, groups over an `await`: 0.2 kB. A fragment as a value, `ref`, a warning for rows without `key`: 0.2 kB
- One broken part stops the drawing of its whole root (told once in the console, and it goes on when it works again). A wall around parts: 0.1 kB
- Two tabs that sort the same list: nothing is lost, but one order wins. Lists without `id` are merged only as a whole; development warns when that loses a change
- `list = {...}` (a new object in the variable) after `keep(list)`: the new one is not kept, silently. `const` prevents it, nothing else does
- Developer tools: there is no "what changed and who did it", and there cannot be a cheap one

## 6. What we should take from it

- **6.x now:** a check in development that draws each element again twice a second and compares: "this part shows an old value". **Not built for jods**, only here, where `alike()` compares two results in 6 lines. It should find reads that tracking missed (`Date.now()`, a plain variable, a class field)
- **6.x now:** `bind(item, "name")` for fields, and the rule that a number field with the focus is not rewritten when its text already means that number. It removes local state from every quantity field
- **6.x now:** `like`, an example in place of `validate`: the type, the check and the default for new fields in one line. Bad rows leave, good ones stay, and the damaged text is copied to a second key first
- **7.0:** views as functions, `show(root, view)`, and one `merge(live, from, to)` for load, tabs, undo and redo
- **7.0, to decide:** no tracking as the core. It has the fewest lines and bytes here and is about as fast as lit-html, but loses in `reverse`, perhaps in `add`, at rest, and in typing with 1,000 kept things
- **Never:** wrapping timers and promises of the browser

## 7. The three strongest arguments against it

1. **It hides a cost that grows.** Today's app is fine, and in two years a page with 40 parts and a slow filter burns 5% of a phone and feels late. Tracking pays only for what changed. The way out, `memo`, is a list of dependencies again, as in React
2. **Polling is hard to defend.** "It asks the page 10 times a second" will be the first line of each review, also when 0.2% is true. Tests with a stopped clock see an old page until they call `draw()`
3. **The bar was too low.** Put the same `keep` and a `bind` next to lit-html and it needs about 1.5 kB more per app (5.9 kB for the library, here 4.4) and, as a guess, 20 lines more. The new thing is small then: nobody has to call `update()`

## 8. What I did not check

- Firefox, Safari and real phones. I only took `moveBefore` away in Chrome to test the other way. No battery, no hidden tab for hours
- Agents that write apps with it without knowing the tests. I read the tests, so my 93 lines per app cannot be compared with the 186 (jods) to 262 (Preact) per app of agents that did not know them
- Chrome keeps localStorage per process for a moment, so two tabs that save in the same millisecond may still lose one change. The random test has one exact storage
- The machine had a load of 5 to 40 while I measured. Compare inside a table, not between tables. The cap for rest and the later save came last, so the quiet table of rows is from an earlier build
- Nested custom elements in large numbers beyond 300, `<select multiple>`, radio groups, very long texts

Run it: `node checks/fuzz.mjs 3000`, `checks/behaviour.mjs`, `checks/followup.mjs`, `checks/scale.mjs`, `checks/patched.mjs`, `checks/size.mjs`.
