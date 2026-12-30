---
"jods": major
---

Version 7: one counter in the core instead of lists of listeners. The store is 1.1 kB smaller (gzip), a page with elements and templates 1.4 kB, `history()` 1.1 kB. [Upgrading to version 7](https://jods.run/upgrading) has every difference with an example.

**Who listens hears once, when your code is done.** `s.first = "Ada"; s.last = "Lovelace"` calls a subscriber once, a moment later, and not twice inside of the assignments. Is the next line of your code in need of it, for example in a test? Call `flush()` from `jods`. An error in a subscriber is printed, and the assignment goes on.

**A store is only its data.** `store.subscribe(fn)` is `onUpdate(store, fn)`, and `store.getState()` is `json(store)`.

**Elements draw what `render()` read, and nothing else has to be said.** `store = s` and `stores = [s]` can go. A store of another library is not followed any more: listen to it in `onconnect()` and call `this.update()`. `static hydrate = true` can go too: with `html` from `jods/html/hydrate`, the first drawing takes over the HTML that is there.

**A component can be a function.** For one that only shows something, `define("my-app", () => html`...`)` of `jods/element` is enough, with props `define("user-card", { size: 40 }, ({ size }) => html`...`)`. Classes stay as they are.

**One import for a component.** `jods/web` has everything of `jods`, `jods/element` and `jods/html`: `import { define, html, store } from "jods/web"`. The other entries stay.

**`batch()` draws the page before it returns.** It is not needed any more for one call instead of many.

**`jods/live` takes the place of `jods/persist` and `jods/sync`.** `persist(todos, "todos")` keeps a store on this device, with the same call as in `jods/persist/local`. `sync(todos, "/live")` shares it with everybody. Both work offline, two people can change the same list at the same time, and `history()` takes back only what this person did:

```js
import { store } from "jods";
import { persist, sync } from "jods/live";

const todos = store({ items: [] });
persist(todos, "todos"); // this device, all tabs
sync(todos, "/live"); // everybody else. On the server: serve(todos, socket) of jods/live/server
```

`persist()` has no options, `usePersist()` is gone, and what version 6 has saved is not read by itself. The upgrade page has [what to write instead](https://jods.run/upgrading#save-and-share), and the lines that take over saved data. Saving costs 4.3 kB more than in version 6 (gzip), so a page that only saves gets about 2.8 kB larger.
