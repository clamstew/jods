# items: a change names the item, not its place

**Idea.** On the small core of `claude/moon-five`. Every object of a store gets a name, in a list from its `id`. Every field and every place in a list has a stamp, and the newest stamp wins on every side. Undo and sync read the same changes. See `src/items/index.ts`.

**Run** (in `experiments/lab`): `node items-fuzz.mjs ../../src 3000`

**What is missing**

- A card that two people move to two columns at the same moment is in both
- Notes about deleted items stay in memory as long as the store lives
- A new connection sends the whole state once
- Options of `jods/sync` and `jods/history` 4.5, such as filters for keys and the list of states
- Types
