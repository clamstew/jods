# Undo written the short way, on the core of today

**Verdict: yes, do it, in 6.0.** It works on today's core. A page with undo gets 749 B smaller (11%), the store page stays the same, and a write no longer costs more when the store is large. 2,817 of 2,826 tests pass and 5 fail (4 are skipped). None of the 5 is a plain mistake, but two answers in our FAQ turn around and one promise about dates goes. That is why I say 6.0. If you call those repairs, nothing in the code stops a 5.x.

It is not as small as the prototype (1,253 B), and will not be: most of the rest is what the prototype leaves out.
Branch `claude/undo-trial` (local, one commit), folder `D/undo`. New file: `src/history/steps.ts`.

## How it works
Before each write the engine says which object will be written. Undo keeps a copy of only that object (not of what is in it). To go back it puts the copy in and keeps what was there, so the same step also goes forward. I store object + old content, not single keys: that is shorter, and it keeps the order of keys. `entries[i].state` is made when someone reads it.

## Size (gzip, `pnpm size`; "before" is 414e83197, the start of this branch)
| | main | before | after | change | limit |
| --- | ---: | ---: | ---: | ---: | ---: |
| `{ store }` | 3,407 | 3,442 | 3,440 | -2 | 3,450 |
| all of `jods` | 5,076 | 5,100 | 5,100 | 0 | 5,100 |
| store, element, html | 8,391 | 8,407 | 8,411 | +4 | 8,450 |
| **`{ store }` + history** | 6,949 | 6,950 | **6,201** | **-749** | 6,950 |
| history entry alone | 5,206 | 5,176 | 4,841 | -335 | 5,250 |
| small page with undo (own bundle, not `pnpm size`) | 11,872 | 11,856 | 11,168 | -688 | none |

- History on top of the store: 3,508 to 2,761 B. About 115 B of that could be had today without the idea (a shorter `pulse.ts`: 55 B measured, fields set in one place: about 60 B, a guess)
- The engine call costs 13 B for everyone. I took 17 B out of three other lines of the engine to pay for it. Those can go in alone

What each promise costs in the new code (measured by taking it out): typing as one step 595 B, `throttleMs` 137, no step for a write to a removed row 122, `state` and `diff` in entries 117, methods that work alone 52, order of keys 40.

## Speed and memory (Node, ms, one process per build, middle of 1 to 9 runs, load about 2)
| | 100 rows: main | new | 10,000 rows: main | new |
| --- | ---: | ---: | ---: | ---: |
| 1,000 single writes to rows | 34 | 8 | 2,956 | 15 |
| 1,000 `push()` | 156 | 7 | 2,847 | 75 |
| 10,000 writes in a loop, one number | 264 | 43 | 23,012 | 79 |
| 10,000 writes in a loop, rows | 320 | 57 | 30,357 | 99 |
| the loop with one number, also saved with `persist/local` | 260 | 43 | 23,617 | 90 |
| the loop with rows, in one `batch()` | 6 | 7 | 87 | 42 |
| 40 undo and 40 redo | 5 | 1 | 656 | 1.3 |
| **slower:** read all 50 states the first time | 0 | 8 | 0 | 256 |
| **slower:** 1,000 writes to a row that moved to another list | 31 | 49 | 2,769 | 6,607 |
| kB after 1,000 steps, 50 kept | 200 | 204 | 6,116 | 992 |
| kB after 1,000 steps, all kept | 2,399 | 1,240 | 100,846 | 2,635 |

The moved row is slow because undo looks through the whole store to see if the row is still in it. Can be repaired, I guess for about 45 B.

## What undo promises today, and does the prototype have it?
| Promise | Prototype | New |
| --- | --- | --- |
| Each write from outside is a step, `batch()` is one | no: one step for each click | yes |
| What a subscriber writes belongs to the step | only by timing (from reading, not tried) | yes |
| Typing is one step, until a pause of a second or another write | only by field and time | yes |
| Deleted text, paste, IME, held Backspace, a comma that makes a tag | no, deleted text is lost | yes |
| `flush()`, `throttleMs`, `travelTo()`, `active` | no | yes |
| `entries` with `state`, `diff`, time; `currentIndex` | no | yes, made when read |
| `canUndo` / `canRedo` wake readers, `clear()`, `maxEntries`, `destroy()` | yes | yes |
| Computed values are not stored; getters stay | a getter makes undo throw | yes |
| A store inside a store | not tried | yes, and it stays a store (today it turns into a plain object) |
| `History` class, own subclasses, methods taken apart | no class; methods work alone | yes |

## The 5 tests that fail (I changed none)
1. `faq`: "an object in two places becomes two objects after an undo". It stays one now
2. `faq`: "an undo makes new objects". A row in a variable still works now. `AGENTS.d.ts` and `USAGE.md` say the old thing too
3. `dates`: "a Date that is changed in place does not change the steps before". `s.due.setTime()` is no write to the store, so undo cannot see it. **A real loss.** `s.due = new Date()` works
4. `snapshot`: entries share their unchanged parts. Each state is a full copy now, made once when read
5. `reactive`: a list of internal names. `places`, `at` and `was` do not exist anymore

`snapshot.ts` is only used by its own test and the test adapter now, so it and 3 of its tests would go. In `test-adapter.ts` I removed one line about a field that is gone.

## What a user would notice
- **Better:** a row in a variable is not lost after undo. One object in two places stays one. A store inside stays a store. Class instances, `NaN`, `-0` and BigInt survive, and circular data no longer throws. `undo()` calls a subscriber once, not twice, when it takes away a key. Keys keep their order
- **Worse:** a change behind the back of the store is not undone (a Date in place, the raw object, an object that another store has too). `diff` and `state` take time at the first read. An entry kept in a variable after it left the list can show a wrong state
- **Different:** a function that was replaced goes back too. After an undo in which a subscriber writes, that entry can show what it wrote

## How I checked
- `undo.mjs`: 2 of 3,000 programs differ from main. In the one I followed, a subscriber that calls `undo()` runs again for keys it did not read, in main only. I did not follow the other
- Own fuzzers in D: rows, moves, sorts and dictionaries (`rich.mjs`, 6,000 programs, 48 differ, all with a subscriber that writes; those I read had an extra step after an undo). The same with shared rows and rows in variables: 6,000, no broken rule. Typing (`type.mjs`, 4,000, 6 differ in state or index)
- `fuzz.mjs` stops at the known differences above, so it says little about rarer ones
- Not tried: a real browser, React and Preact apps beyond their tests, the `formal` checks
