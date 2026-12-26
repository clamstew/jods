# record: one small record for each write, and everything else reads it

## 1. The idea

Each write makes one record: the object by a name that never changes, the key, the time with who wrote it, and the value. Undo, redo, saving, a second tab, sync between people, `lastChanges()` and a bug report that can be played again all read this one record; "the later one counts" is the only rule for bringing two sides together.

```ts
import { draw, history, html, save, state, sync } from "record";

const list = state({ items: [] as { name: string; packed: boolean }[] });
save(list, "packing-list"); // localStorage, and in step with other tabs
const steps = history(list); // one click is one step, typing in one field is one step
const line = sync(list, (text) => socket.send(text)); // other people; line.receive(text), line.hello()

list.items.push({ name: "Tent", packed: false }); // plain writes, no ids, no batch()
steps.undo(); // only what this tab did
```

A record: `[".items.1", "name", "0loyw3v1p" + "k3x9…", "Tent"]`. Code: `lib/` (1,080 lines with comments, 90 of them only for development), all tests in `test/`.

## 2. What would prove it wrong (written 17:25, before the build), and what happened

| Written before | Result |
| --- | --- |
| 1. The random test finds sides that differ or a lost change, and no simple rule fixes it | **Open.** 12 real mistakes found and fixed with small rules. At the end: 14,000 ordinary sessions (2 and 3 people, 2 and 3 tabs, wrong clocks, reloads, lines cut, messages doubled and in another order), **0 wrong**. With everything mixed in one turn (2,000): **1 ended different, and I do not know why** (`node test/differ.mjs 6 501681 1`). With the same object twice in one list (2,000): 3 wrong |
| 2. Undo + saving + tabs + sync need more than 4.5 kB | **Hit, by 116 B**: 4,616 B on top of the state (jods today: 8,300 B with shared parts counted once) |
| 3. Packing bigger than lit-html's 5,103 B, or three apps over 463 lines or 16,011 B | **Hit for bytes**: 7,100 B and 18,057 B. Not for lines: 330 |
| 4. A store alone slow or big: a write over 1.3 us, more memory per row, a table 20% slower than lit-html | **Not hit** for the store. The page with 1,000 rows needs *more* memory than jods (1,208 against 827 kB). **Table: open.** It was never in one run with lit-html; by way of jods it is 0.5 to 1.3 times lit-html, adding rows is the worst |
| 5. `lastChanges()` does not name the line of a planted bug | **Not hit**: it names the line and who called it |

## 3. Numbers

| Three apps, 51 hidden tests | Tests | Lines | Tokens | JavaScript | Packing alone |
| --- | ---: | ---: | ---: | ---: | ---: |
| **record** | 51 | **330** | **3,810** | 18,057 B | 63 lines, 7,100 B |
| jods 5.0.5 | 51 | 441 | 4,824 | 35,577 B | 14,155 B |
| Preact with signals | 51 | 502 | 4,998 | 29,023 B | 9,408 B |
| lit-html, plain objects | 51 | 463 | 4,813 | **16,011 B** | 132 lines, **5,103 B** |

| Bytes, gzip, on top of the state | record | jods 5 |
| --- | ---: | ---: |
| state alone / with the page | 670 / 2,266 | 3,448 / 8,428 |
| undo alone / saving and tabs alone / sync alone | 4,012 / 4,234 / 3,914 | 3,474 / 1,092 / 4,368 |
| undo + saving + tabs (what packing needs) | 4,477 | 4,417 |
| **all four** | **4,616** | **8,300** |

The log is 3.8 kB and comes with the first of the four; each further one is 140 to 470 B. So it pays with sync, and not for undo or saving alone.

1,000 rows in the browser, ms, on a very busy machine, all in the same run, so only the ratio counts (`yard.mjs rows 9`). A second run gave 10% more for create and 20% more for add than jods, and less for the rest but one:

| | create | edit | tenth | select | swap | reverse | remove | add | memory kB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| record, everything drawn again | 80.6 | 4.5 | 22.0 | 1.0 | 7.1 | 63.2 | 8.3 | 114.2 | 1,208 |
| jods 5.0.5 | 81.0 | 5.7 | 32.4 | 1.7 | 7.9 | 65.1 | 10.0 | 116.0 | 827 |

| Microseconds, node, busy machine: record / jods | 1,000 rows | 10,000 rows |
| --- | ---: | ---: |
| one write, nobody listens | 0.17 / 0.22 | 0.12 / 0.41 |
| one write with undo | 15 / 452 | 4 / 4,400 |
| one write with undo and saving (jods saves 100 ms later) | 50 / 466 | 592 / 4,400 |
| a push with undo | 304 / 859 | 475 / 4,100 |
| 1,000 writes in one turn, nobody listens | 92 / 507 | |
| making the rows | 353 / 75 (jods waits until they are read: 367) | |

One row costs 129 B in the state (jods 330 B), with undo 358 B (389 B). Loading 10,000 saved rows takes 150 ms, once.

## 4. What got better, what got worse

Better:
- **Undo takes back only what this tab did.** I ran one test with real key presses in two tabs (`test/page.mjs`) against all four packing apps. In jods, Preact and lit-html, undo in tab A also removes what tab B did a moment ago, and after a reload it is still wrong. Here not. That is what the 2 kB more than lit-html buy
- "Undo from the records" was right in 621 of 1,000 sessions in the first try of today. Here 1,000 of 1,000, because an undo is a new record, and only for keys whose last writer is me
- Changes in the same moment in two tabs: 0 of 2,400 lost (5.0: 144 of 1,373). Saving and sync together (#430): 0 of 1,000 orders wrong. #303, #373, #440, #461, #474, #501, #517 are cases in `test/cases.mjs`, all right
- One click with two writes (a move) is one step without `batch()`: the turn is the unit, and `window.event` says which click it was
- **Saving**: whole state plus the last records. Only records grow without end (30 rows, 10,000 changes: 1.7 MB against 10 to 21 kB). Each turn adds a piece under its own key, nothing is ever overwritten, and after 100 pieces one new whole piece replaces those that are in it. A damaged piece stays and is left out; a full storage keeps all in memory and saves at the next change that fits; an emptied storage is filled again. A click writes about 210 letters with 30 rows and 1,000 to 1,800 with 1,000 rows (clean-up included), not the whole list (1,300 and 43,000)
- **For agents.** Planted bug: adding "socks" makes the packed "Socks" not packed. `lastChanges(20, "[1].packed")` prints:
  ```
  #5 items[1].packed: false -> true   at pack (trip.ts:19)   (…, drawn in #4)
  #7 items[1].packed: true -> false   at tidy (trip.ts:10) < add (trip.ts:14)   (…, drawn in #6)
  ```
  The cause in two lines, without a guess. The same records are a bug report: 1,267 letters, and `replay(state, report, n)` shows that turn 7 broke it. In production it costs 0 B

**Delete against edit**: the delete wins on all sides, also against a sort at the same time. A deleted row that comes back because somebody typed in it looks like a bug; and nothing is lost, as undo of the delete brings it back *with* the edit of the other person. **Move against move**: the card is where it was moved to last. **Delete against move**: mostly the move wins, but after an undo in between the later one counts (at most 1 in 100 sessions).

Worse:
- Storage is 2 to 4 times plain JSON with 1,000 rows, 7 to 16 times with 30
- Removed things are never forgotten: 3,000 added and removed again leave 368 kB for an empty list. localStorage is then full after 20,000 to 40,000 of them. **This must be solved before anybody uses it**
- Once in 100 writes the clean-up of the storage takes 8 ms with 1,000 rows and 57 ms with 10,000. A push costs more than a write, as the list is compared
- The code is hard. `log.ts` is 500 lines, and I found the last six mistakes only near the end, when I gave the random test more kinds of writes (an empty list, `(groups[key] ??= []).push({ … })`, undo of a sort of plain values, one new object put in twice, a list deleted and started again, a moved item in a new list). There may be more. Before that it had said "0 wrong in 18,000". Six of seven mistakes that I put in on purpose were seen by the random test, the seventh by `test/cases.mjs`

## 5. What is missing (guesses in bytes, gzip)

- Forget removed things after 30 days or so: 150 to 250. Read what jods 5 saved: 50. Versions of saved data: 150. Fields that are not saved or sent: 80
- Two people type into the same text: the last one wins for the whole field. Real text merging is 1,500 to 3,000. `count++` by two people at once counts once: 150 for a counter
- Errors for wrong calls: 200 in development. Trees: two moves at once can make a circle: 150
- Known limits: the same object twice in one list, or in two lists and then replaced by a copy, counts as a new object. So an edit of the other person at that moment is lost, or the item is there twice (129 of 2,000 mixed sessions had an item in two places). `{ ...item }` is how many people write, so this one matters. A raw object that is kept and written to in a later turn is not seen. A clock far ahead wins. Records from strangers are not checked: only for people who trust each other
- The page part has no components, SSR, hydration, SVG or error texts. The other prototypes answer that

## 6. What to take

- **6.x now**: `lastChanges()` with the line of code (development only, about 90 lines, needs no records). It is the best part for its price
- **6.x now**: undo only where the last writer of the field is this tab. I think it works with the undo of today if each change says who made it; I have not tried
- **6.x now**: `test/page.mjs` and the wild kinds of `test/random.mjs` as tests, whatever the inside looks like
- **6.x now**: pieces under their own keys, never overwritten, in place of one JSON text that two tabs write
- **7.0**: one log under undo, saving, tabs and sync, **if sync stays in jods, and only after the open case and the clean-up are solved**. It halves the bytes, and the cases between the parts (#430, #461, #517) go away
- **7.0**: names given by the library, so an app needs no `id`
- **Never**: the log for an app that only wants to save. A few lines with `JSON.stringify` do that

## 7. The strongest arguments against it

1. Most apps have one person and one tab. For them lit-html and 70 lines more are smaller, easier to read, and an agent can repair them. Nobody will repair `log.ts`
2. A list that only grows is a debt. The clean-up is exactly where such systems lose data, and I have not built it, so my numbers are too good
3. People with real sync needs take Yjs (25 kB, in use for many years) or a server that decides. "Half the size of jods" is no argument against either

## 8. What I did not check

Real networks, Safari and Firefox, phones. More than 3 people. States over 10,000 rows. Localstorage full *and* the page closed: what did not fit is then gone, and the app is not told. IndexedDB. Whether agents write better apps with this: no agent has seen it. Speed on a quiet machine. The apps are by me, who knew the library
