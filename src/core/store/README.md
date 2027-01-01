# How a store works

All of it is in `engine.ts`, about 550 lines. `computed()`, `json()`, elements, `history`, `persist` and `jods/live` stand on it.

**The idea:** each key has the number of its last write. Who reads writes down what it read, and how many writes there had been by then. When the code that writes is done, everyone who listens looks whether one of these keys has a higher number now, and runs again only then.

- A **watcher** is someone who reads: a subscriber, an element, or a computed value while it runs. Its list `l` holds `[source, key, number]`, one after the other. A source is what was read: an object of a store, a store as a whole, or a computed value
- A **node** is one object of a store. It is also the handler of its proxy, and has the numbers of its keys. There is one for each object that somebody read, and none for each key. It does not know who listens to it
- A **write** raises the counter `G.gen`, gives that number to the key, and puts the stores of that object on the list `dirty`. It tells nobody
- **`flush()`** runs by itself a moment later, as a microtask. It asks the subscribers of each store on that list, then the elements, and then undo, saving and sharing (`h`), until nothing is written any more
- A **computed value** is a source and a watcher. It runs when somebody reads it and something that it read was written since. Nobody has to clean it up

So a store that nobody reads costs next to nothing, and a row needs one node for each object in it.

## An object in several stores

There is one node for each object on the page, not one for each store. After `ui.open = board.cards[0]`, both are the same object, and `===` says so.

- A node belongs to the store that read it first (`s`), and knows the others that it was put into (`in`). What is in it gets these too, when somebody reads it (`join()`)
- A store that was put into another one knows that as well, in the same way
- `heard(node)` gives all stores that hear of a write: its own, the others, and those that one of them is in. Undo, saving and `json()` of each of them hear of it
- An object that has left a store still knows that store. Who follows all of that store is asked once too often then, and who reads single keys is not. Undo looks whether the object is really in there (`only()`)

These references are weak: an object that lives long does not keep the stores that come and go with a component.

## Rules that must stay

Each one is there because an app would notice.

| Rule | Without it |
| --- | --- |
| A subscriber that changes what it reads runs at most twice more, and then waits for the next write | The page hangs, or it does not see its own change |
| Two that answer each other for ever stop after 99 rounds, and the console says so | The page hangs |
| A subscriber that fails, or reads nothing, hears of everything in the stores that it read before | It never runs again |
| An error in one subscriber does not stop the others | One mistake stops the whole page |
| Two copies of jods on one page work together. `G` is the same for both | Computed values and elements of the other copy are old |
| A subscriber that takes another store as a whole, for example with `json(other)`, hears of its own store only. Single keys of another store wake it. Elements and computed values follow all stores that they read | One that saves two stores, and then writes the time into the second one, never ends |

## Known, and left as it is

- The subscribers of one store run in the order in which they were added. Those of an inner store run before those of the store around it
- A new object that is put deep into two stores in the same turn, and that one of them only saves and never shows: what the other one writes into it is saved with the next change of that store
- A store inside a store: a subscriber of the outer one that reads `json(inner)`, and later writes to `inner`, hears of its own write
- A `get` in an object inside the store is plain JavaScript: JSON has its value, so after an undo or a load it is a plain value. One of the store itself is a computed value that keeps no result
- `json()` looks past a proxy that an app puts around a store or a part of one, for example to hide a field. One inside a store, or around a plain object, is read as the app wrote it
- `formal/tla` has the models of the 4.x core. The checks in `formal/checkers` run against this one, and say what is different
