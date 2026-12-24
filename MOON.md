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

**What is missing**

- A new connection sends the whole state once
- A client whose clock is more than a day ahead is refused, and only the other side has an error for it
- Undo steps are not saved
- Options of 4.5, such as filters for keys, versions and `migrate` of `persist()`, and the list of states of `history()`
- Types
