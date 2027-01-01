---
"jods": major
---

Version 7: one counter in the core instead of lists of listeners. The store is 0.6 kB smaller (gzip), and a page with elements and templates 0.7 kB. [Upgrading to version 7](https://jods.run/upgrading) has every difference with an example.

**Who listens hears once, when your code is done.** `s.first = "Ada"; s.last = "Lovelace"` calls a subscriber once, a moment later, and not twice inside of the assignments. Is the next line of your code in need of it, for example in a test? Call `flush()` from `jods`. An error in a subscriber is printed, and the assignment goes on.

**A store is only its data.** `store.subscribe(fn)` is `onUpdate(store, fn)`, and `store.getState()` is `json(store)`.

**Elements draw what `render()` read, and nothing else has to be said.** `store = s` and `stores = [s]` can go. A store of another library is not followed any more: listen to it in `onconnect()` and call `this.update()`. `static hydrate = true` can go too: with `html` from `jods/html/hydrate`, the first drawing takes over the HTML that is there.

**A component can be a function.** For one that only shows something, `define("my-app", () => html`...`)` of `jods/element` is enough, with props `define("user-card", { size: 40 }, ({ size }) => html`...`)`. Classes stay as they are.

**One import for a component.** `jods/web` has everything of `jods`, `jods/element` and `jods/html`: `import { define, html, store } from "jods/web"`. The other entries stay.

**A row that `splice()`, `pop()` or `shift()` took out can be changed and put back.** Until now the page showed such a change, but `json()`, undo and saving did not have it. So it is not the plain object any more that you once put in: compare an `id`, and take `json(row)` for a copy.

**`useJods()` gives the same objects until something changes that the component reads,** in React and in Preact. An effect with `[rows]` that sets state ran without end before.

**A translation keeps only the language in the store.** `i18n(settings, { en, es: () => import("./es.json") })` of `jods/i18n` loads a language when somebody asks for it, and then draws everything that used `t()` once. Keys have types. `i18n(state)` with the texts in the store works as before. The entry is 0.2 kB larger.

**`createDebugger()` of `jods/react` is gone.** It only drew an empty `<div>`.

**`batch()` draws the page before it returns.** It is not needed any more for one call instead of many.

**`jods/persist` has one function.** `persist(todos, "todos")` keeps a store on this device, with the same call as in `jods/persist/local`, and what version 6 has saved under that key is loaded. It adds 1.8 kB (gzip). Two tabs can change the same list at the same moment and both changes stay, and `history()` takes back only what was done in this tab:

```js
import { store } from "jods";
import { persist } from "jods/persist";

const settings = store({ theme: "light" });
persist(settings, "settings"); // this device, all tabs
```

**`jods/live` takes the place of `jods/sync`.** `sync(todos, "/live")` shares a store with everybody. It works offline, and two people can change the same list at the same time. For such a store, `persist()` comes from `jods/live` too:

```js
import { store } from "jods";
import { persist, sync } from "jods/live";

const todos = store({ items: [] });
persist(todos, "todos"); // this device, all tabs, and what the server does not have yet
sync(todos, "/live"); // everybody else. On the server: serve(todos, socket) of jods/live/server
```

`persist()` has no options, and `usePersist()`, `jods/persist/session`, `/indexeddb`, `/filter` and `/adapters` are gone. The upgrade page has [what to write instead](https://jods.run/upgrading#save-and-share).
