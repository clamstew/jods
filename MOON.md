# items: a change names the item, not its place

**Idea.** On the small core of `claude/moon-five`. Every object of a store gets a name, in a list from its `id`. Every field and every place in a list has a stamp, and the newest stamp wins on every side. Undo and sync read the same changes. See `src/items/index.ts`.

`save()`, `load()` and `persist()` keep the stamps with the data. JSON.stringify(store) has none, and then items come twice after a reload.

**Run** (in `experiments/lab`)

- `node items-fuzz.mjs ../../src 1500`: sessions of 2 to 5 sides, also with sides that start again from what they saved
- `cd check && node it-build.mjs && node it-sess.mjs 1500`: the sessions of the independent checker, with `save()` and `load()`
- `node --expose-gc it-tabs.mjs`: three tabs with one saved text, sizes, 20,000 deleted items

**Rules**

- An item is in the list where it was put last, or nowhere when it was deleted last. Who puts it into a second list on purpose has it in both.
- Undo does not take a card back that somebody else moved on.
- A stamp more than one day ahead is refused. Data that was saved here is always loaded.
- Notes about deleted items go after 30 days, when `save()` runs or somebody connects, and not in a store with `history()`. Who was away for longer can bring a deleted item back.

**Never claim**

- "Like Yjs", or "for shared text": two people in one text, or two `+1` at once, and one is lost
- "Never loses an edit": the newest write of a field wins
- "Safe with clients you do not trust": a clock that is up to a day ahead wins for a day, and a client can write anything
- "Messages in any order": it needs one WebSocket, which keeps the order. Otherwise sides can differ until the next connection

**Plan for 5.0.** Each case was found by an independent agent. Build first: `cd experiments/lab/check && node build.mjs && node it-build.mjs`.

| Case | Now | Script, and the name of its case | An idea |
| --- | --- | --- | --- |
| Data that 4.x saved | Read. The old text stays in `<key>.backup` | `it-cases.mjs`, "saved by 4.5" | Done. Undo can take this first load back when `history()` was made before |
| Two devices that each saved with 4.x, then sync | Not tested. Each gives its items new names, so items should come twice | None yet | Names from place and `id`, as for the first state |
| A clock 23 hours ahead | Everyone's stamps move forward, and slower clocks refuse all news. 320 of 700 sessions differ | `it-skew.mjs`, "up to 23 h" | The server says its time when a client connects, and the client corrects its stamps. Compare with that time only, and never with the own clock |
| A client a day ahead | Still refused after its clock is right again, and it does not hear of it | `it-cases.mjs`, "its clock is then put right" | The refusing side answers. The client then writes its values again with new stamps |
| A deleted item after 30 days | Comes back when the app starts with that item, or from a client that was away | `it-cases.mjs`, "deleted 31 days ago" and "away 31 days" | Save which first items are gone, in short form. The server gives each connection its last seen time, and a client that was away too long starts from the server's state |
| Two tabs save at the same instant | The item of one tab is lost when both close | `it-cases.mjs`, "two tabs save" | `navigator.locks`, or a key for each tab that the next start merges |
| Full storage | Saved when the tab closes, if there is room again. No retry before that | `it-cases.mjs`, "storage full" | Try again later, and an `onError` |
| The other side has 4.x | Nothing arrives. The new side reports it, the old one does not | `it-cases.mjs`, "mixed versions" | A first message with the version |
| Messages out of order | 166 of 1,500 sessions differ until the next connection | `it-sess.mjs`, "out of order" | Count messages, and send everything again after a gap |
| Cost of saving | 5,000 items: 7.5 ms, `JSON.stringify` takes 0.4 | `it-cases.mjs`, last lines | Save changes behind the last full text |

**What is missing besides**

- A new connection sends the whole state once
- Undo steps are not saved
- Options of 4.5, such as filters for keys, versions and `migrate` of `persist()`, and the list of states of `history()`
- Types
