# How a store works

All of it is in `engine.ts`, about 700 lines. `computed()`, `batch()`, `json()`, elements, `history`, `persist` and `sync` stand on it.

**The idea:** who reads writes down what it read. After a write, it looks whether any of that is different now, and runs again only then.

- A **watcher** is someone who reads: a subscriber, an element, or a computed value while it runs. Its list `l` holds `[source, key, value]`, one after the other. A source is what was read: mostly a node, or a computed value
- A **node** is one object of a store. It is also the handler of its proxy, and knows who listens to it (`w`). There is one for each object that was read, and none for each key
- A **root key** is a key of the store itself, such as `items` in `s.items[0].text`
- A **write** raises the counter `G.gen`, then tells the watchers of that node, of the root key above it, and of the store. Each compares its list, and runs only if a value is different
- A **computed value** is a source and a watcher. It listens only while someone listens to it, so it needs no cleaning up
- A **batch** collects what was written, and tells at the end

This is why a small store takes 0.9 kB of memory and not 3.9, and why a row takes less than a third of what it took in 4.x: there each key had an object of its own.

## Rules that must stay

Each one is there because an app would notice. The bytes are what a page with `store`, `element` and `html` saved without it, on December 24, 2026. They overlap.

| Rule | Bytes | Without it |
| --- | ---: | --- |
| Who read `s.items` in a subscriber of `s` hears of every change inside of it | 365 | A subscriber that takes the list, and reads it later in a timer, misses changes |
| Subscribers run inside of the write | 176 | One that writes, and then reads what another one makes of it, gets the old value |
| `batch(a)` holds back only the subscribers of `a` | 86 | Subscribers of `b` wait too |
| After a batch, a subscriber also runs for a value that was written and is the same again | 22 | One run less |
| A subscriber that changes what it reads runs twice, and then stops | 17 | It does not see its own change |
| Two copies of jods on one page work together | 13 | Computed values and elements of the other copy are old |

Two more, decided in #530:

- **A subscriber that takes another store as a whole, for example with `json(other)`, hears of its own store only.** One that saves two stores, and then writes the time into the second one, would never end. Single keys of another store wake it. Elements and computed values follow all stores that they read. Tests: `other-store.test.ts`
- **A write asks only those who read that key.** From 10 listeners on, an object gets a list for each key that was written (`ks`): for the first 50 keys, and for each key that at least half of them did not read. With a list for every key, 2,000 rows that ask which of them are selected would take 24 MB. With one for each object, a row took twice the memory. The end of a batch does not use it

## What is slower than in 4.x

| | 4.9.1 | 5.0 |
| --- | ---: | ---: |
| The first write to an object under another key, once, when someone reads only a list of 1,000 | 0.03 ms | 0.44 ms |
| The same with a list of 10,000 | 0.01 ms | 5.0 ms |
| 1,000 writes to one key in a `batch()` | 0.13 ms | 0.17 ms |
| `json()` after another key changed, with 10,000 rows next to it | 0.6 us | 2.4 us |
| A write that nobody hears | 0.9 us | 1.3 us |

**The list of 10,000:** an object can be in the list and under another key too, and only a look at the list can tell. It is needed once for a list, and not when all who listen to the list listen to the whole store too, as `persist`, `history`, `sync` and an `onUpdate()` that reads nothing do.

## Known, and left as it is

- A store inside a store: a subscriber of the outer one that reads `json(inner)`, and later writes to `inner`, hears of its own write and can go on without an end
- The order of subscribers after a `batch()` depends on what they read, and is not always that of 4.x. Do not build on it
- A `get` in an object inside the store is plain JavaScript: JSON has its value, so after an undo or a load it is a plain value. One of the store itself is a computed value that keeps no result
- After two kinds of `set`, the next `json()` can be the old copy, and not everyone hears of it. One is in the store itself and writes only a variable outside of it. The other writes into another object through `this`, such as `this.log.n = v`, and is in an object inside the store or has no `get`: a `computed()` or an element that reads `log.n` does not hear of it. `this.n = v` is always heard. What we tried (#564): to run it with the proxy as `this` calls subscribers twice, and to skip the second call gives an old computed value. A batch around it is right, and costs about 70 B
- `json()` looks past a proxy that an app puts around a store or a part of one, for example to hide a field. 5.0.0 did not. One inside a store, or around a plain object, is read as the app wrote it. A fix costs about 45 B
- `formal/tla` has the models of the 4.x core. The checks in `formal/checkers` run against this one, and say what is different

## When you change it

```bash
pnpm build
node scripts/fuzz/fuzz.mjs dist --oracle   # missed news and old values
node scripts/fuzz/json.mjs .               # json() against a slow, simple copy
node scripts/fuzz/undo.mjs . > new.txt     # undo() in subscribers. Compare with the same of another version
node bench/listeners.mjs .                 # how long a write takes, with each part of jods listening
```

The fields have one letter, such as `w.l`, to save bytes. `Watcher`, `Source` and `G` at the top of the file say what each one means. Why it became this, what was tried and thrown away (`row()`, a list for each object), and all measurements: [the notes of the draft](https://github.com/clamstew/jods/blob/610c091836116674a003542f0f214f9df6077367/MOON.md).
