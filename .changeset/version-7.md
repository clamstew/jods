---
"jods": major
---

Version 7: one counter in the core instead of lists of listeners. The store is 1.1 kB smaller (gzip), a page with elements and templates 1.4 kB, `history()` 1.1 kB. [Upgrading to version 7](https://jods.run/upgrading) has every difference with an example.

**Who listens hears once, when your code is done.** `s.first = "Ada"; s.last = "Lovelace"` calls a subscriber once, a moment later, and not twice inside of the assignments. Is the next line of your code in need of it, for example in a test? Call `flush()` from `jods`. An error in a subscriber is printed, and the assignment goes on.

**A store is only its data.** `store.subscribe(fn)` is `onUpdate(store, fn)`, and `store.getState()` is `json(store)`.

**Elements draw what `render()` read, and nothing else has to be said.** `store = s` and `stores = [s]` can go. A store of another library is not followed any more: listen to it in `onconnect()` and call `this.update()`. `static hydrate = true` can go too: with `html` from `jods/html/hydrate`, the first drawing takes over the HTML that is there.

**`batch()` draws the page before it returns.** It is not needed any more for one call instead of many.

**New: `jods/live` and `jods/live/server`.** A store that is saved, works offline and shows on every other screen, and `history()` takes back only what this person did:

```js
import { store } from "jods";
import { saved, sync } from "jods/live";

const todos = store({ items: [] });
sync(saved("todos"), todos); // this device, all tabs
sync("/live", todos); // everybody else. On the server: serve(socket, todos)
```
