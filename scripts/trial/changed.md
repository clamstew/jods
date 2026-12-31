# What the older tests say about the way from 6 to 7

3,184 tests of 6.2.1 run against 7.0. 1,119 of them failed at first. Most only needed a `flush()`, because subscribers run after the turn now. A script did that (`to-seven.mjs`); the rest was read one by one. 51 tests got another expectation or were removed. This is the list of what is really different, so it is also the list for "From 6 to 7" (#690).

Tests of `persist` and `sync` of 6.x are not in here: both are gone in 7.0, and their tests with them. What `jods/live` and `jods/persist` promise has tests of its own (`src/__tests__/live`, `src/__tests__/persist`).

## Another behaviour, with a test for the new one

| 6.x | 7.0 | Test |
| --- | --- | --- |
| A subscriber runs inside of each write | It runs once after all writes of a turn, or at `flush()`, or at the end of `batch()` | `docs/which-tool`, `docs/guides` |
| `s.n = 1; stop()`: the subscriber has run for the change | It has not, and it does not hear of it any more. `flush()` before `stop()` if that matters | the examples `change-tracking.js`, `basic.ts` |
| `batch(a, …)` tells the subscribers of `a`. Those of `b` are told at each write in it | The end of the outer batch tells everybody, whatever store they read | `batch` |
| An error in a subscriber is thrown by the write | It is printed with `console.error`. The write goes on, and the others are told | `core/store/missed-notify` |
| What the first drawing of an element writes itself does not draw it again | It draws again until nothing changes, two times at most. So `if (s.n < 3) s.n++` ends right | `element` |
| A loop (a drawing that always changes what it reads) stops after 8 drawings | It stops after 2 more. `jods.dev` says which key it is, or that `update()` was called | `element`, `element/onrender` |
| An element with `store = s` draws at every change of `s` when its drawing read nothing of it | It draws again for what it read. A plain variable that decides what is read has to be in a store too | `element/auto-track`, `element` |
| `static hydrate = true` takes over the HTML of a server, and only then | `html` of `jods/html/hydrate` always does. No option. `onconnect()` runs before the first drawing | `element/static-hydrate`, `element/hydrate-events` |
| With `static hydrate`, a `Node` that `render()` returns waits for the first change | It replaces the HTML of the server at once | `element/node-render` |
| A new Symbol key draws a component with `useJods()` again | It does not: Symbol keys are not followed | `frameworks/*/useJods…-fine-grained` |
| `getState()` keeps functions and getters | `json()` has values only | `core/store/getters`, `core/store/computed-stale` |

## Gone, and what to write instead

| Gone | Instead | Tests removed |
| --- | --- | --- |
| A store of another library as `store` of an element, with its `subscribe()` | `onconnect() { this.stop = other.subscribe(() => this.update()) }`, tested in `element/auto-track` | 11 in `element` |
| `_paint()`, `_queued`, `_subs` of an element (never documented) | `update() { this.frame ||= requestAnimationFrame(() => { this.frame = 0; super.update(); }); }` as in the docs, tested in `element` | 1 in `element` |
| A batch that is still open holds subscribers back | Nothing holds them back beyond the turn | 1 in `core/store/key-tracking`, 2 in `core/store/right-in-4-6` |
| `store.subscribe()`, `store.getState()` | `onUpdate(store, fn)`, `json(store)` | 1 in `dev-hints`; all others use the new ones now |
| The inside of the old key tracking | | 1 in `core/store/symbol-keys` |

A `flush()` in front of an `expect()` that something was *not* called has to stay, also when the test passes without it: without it nobody has heard yet, so the test could not fail.

## What reading them found

Four things in 7.0 that the random tests had not seen, all repaired:

- The space between two values was lost when the HTML of a server was taken over. **6.2.1 has that too, see #699.**
- `canUndo` and the others drew twice when they were read through a computed value.
- An attribute that `render()` sets drew the element three times, also when it had that value already.
- An error in `batch()` left a batch open that was begun inside of it.

And one message in development was missing: that the HTML of the server is another one than the template.
