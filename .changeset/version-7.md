---
"jods": major
---

Version 7: one counter in the core instead of lists of listeners. Compared with 6.3.1, the store is about 0.46 kB smaller (gzip), and a page with elements and templates about 0.31 kB. [Upgrading to version 7](https://jods.run/upgrading) has every difference with an example.

**Who listens hears once, when your code is done.** `s.first = "Ada"; s.last = "Lovelace"` calls a subscriber once, a moment later, and not twice inside of the assignments. Is the next line of your code in need of it, for example in a test? Call `flush()` from `jods`. An error in a subscriber is printed, and the assignment goes on.

**A store is only its data.** `store.subscribe(fn)` is `onUpdate(store, fn)`, and `store.getState()` is `json(store)`.

**Elements draw what `render()` read, and nothing else has to be said.** `store = s` and `stores = [s]` can go. A store of another library is not followed any more: listen to it in `onconnect()` and call `this.update()`. `static hydrate = true` can go too: with `html` from `jods/html/hydrate`, the first drawing takes over the HTML that is there.

**A component can be a function.** For one that only shows something, `define("my-app", () => html`...`)` of `jods/element` is enough, with props `define("user-card", { size: 40 }, ({ size }) => html`...`)`. Classes stay as they are.

**One import for a component.** `jods/web` has everything of `jods`, `jods/element` and `jods/html`: `import { define, html, store } from "jods/web"`. The other entries stay.

**A row that `splice()`, `pop()` or `shift()` took out can be changed and put back.** Until now the page showed such a change, but `json()`, undo and saving did not have it. So it is not the plain object any more that you once put in: compare an `id`, and take `json(row)` for a copy.

**`useJods()` gives the same objects until something changes that the component reads,** in React and in Preact. An effect with `[rows]` that sets state ran without end before.

**A translation keeps only the language in the store.** `i18n(settings, { en, es: () => import("./es.json") })` of `jods/i18n` loads a language when somebody asks for it, and then draws everything that used `t()` once. Keys have types. `i18n(state)` with the texts in the store works as before. The entry is 351 B larger than in 6.3.1.

**`createDebugger()` of `jods/react` is gone.** It only drew an empty `<div>`.

**`batch()` draws the page before it returns.** It is not needed any more for one call instead of many.

**`jods/live` takes the place of `jods/persist` and of `jods/sync`.** `persist(todos, "todos")` keeps a store on this device. `sync(todos, "/live")` shares it with everybody. It works offline, and two people can change the same list at the same time. What version 6 has saved under that key is not loaded: the upgrade page has the lines that take it over.

```js
import { store } from "jods";
import { persist, sync } from "jods/live";

const todos = store({ items: [] });
persist(todos, "todos"); // this device, all tabs, and what the server does not have yet
sync(todos, "/live"); // everybody else. On the server: serve(todos, socket) of jods/live/server
```

`persist()` has no options, and `jods/persist`, `usePersist()`, `jods/persist/session`, `/indexeddb`, `/filter` and `/adapters` are gone. The upgrade page has [what to write instead](https://jods.run/upgrading#save-and-share).
