# From 5.x to 6.0: draft of the migration guide

This belongs to the trial on branch `claude/six-trial` (local, not pushed). 6.0 has no yes from Clay. Each example below was run on 5.0.4 plus the open changeset and on the trial. TypeScript finds the lines marked (TS). The rest you find by searching.

## The short version

| Search for | Change it to | If you forget |
| --- | --- | --- |
| `onUpdate(` or `.subscribe(` with a callback that only takes a list or object | Read what you need in the callback, or `json(s.rows)` | Your callback does not run for a change inside |
| `diff` in an import from `jods`, `jods/react` or `jods/preact` (TS) | `import { diff } from "jods/diff"` | Build error, or `undefined` with `require` |
| `denyList`, `allowList`, `sensitiveKeys`, `persistenceFilter` in `persist()` from `jods/persist` (TS) | `filter: filter({ ... })` from `jods/persist/filter` | `persist()` throws and names the import. Nothing is saved |
| `NEVER_PERSIST` in a store | Add `filter: filter()` | The same error |
| `sensitiveKeys`, `allowKeys`, `allowPaths` in `sync()` (TS) | `protect: protect({ ... })` from `jods/sync/protect` | `sync()` throws and names the import. Nothing is sent |
| `.diff` on an entry of `history()` (TS) | `diff(h.entries[i - 1].state, h.entries[i].state)` | It is `undefined`. JavaScript gives no error |
| `sync` or `patch` into a store that starts as `store({})` | Send the whole state first, or `patch(store, state)` before `sync()` | Later changes are dropped |

`jods/element`, `jods/html`, `jods/persist/local`, `computed()` and `batch()` need no change. The three test apps of the yardstick run without one changed line.

## 1. `onUpdate()` and `subscribe()` run only for what they read

The docs of 5.x say this already. In 5.x a callback also ran for everything below a key that it read.

**You take a list and use it later. This breaks, without an error:**

```js
let rows;
onUpdate(s, () => { rows = s.rows; });      // 5.x: also runs for s.rows[0].done = true. 6.0: no

onUpdate(s, () => { rows = json(s.rows); }); // both: runs for every change inside
```

The same in a timer or after `await`. Read before you wait:

```js
onUpdate(s, () => { const rows = s.rows; setTimeout(() => save(rows)); });       // 6.0: not for a change inside

onUpdate(s, () => { const rows = json(s.rows); setTimeout(() => save(rows)); }); // both: for every change inside
```

**Fewer runs. Most code gets faster and needs no change:**

- One row or one field that was read: no run for the other rows
- `s.rows.length`: runs for `push()`, no longer for `sort()` and `reverse()`
- `Object.keys(s.map)` and `"a" in s.map`: no run when only a value changes
- A callback that adds to a list, such as `log.pages.push(s.page)`: adds once. 5.x added it twice for each change (`a,b,b,c,c` instead of `a,b,c`)

**Stays the same:** a callback that reads nothing before it waits (it runs for every change), `json(s)`, and `s.rows.map(row => row.title)`.

**A store inside a store:** `onUpdate(outer, () => outer.inner)` no longer hears of changes in `inner`. Read `json(outer.inner)`, or subscribe to `inner`. `persist`, `history` and `sync` on the outer store still hear of all.

**An element with `store = s`** that only takes `s.items` in `render()` and draws nothing from it no longer draws again for a change inside.

**The order:** a callback that reads nothing now runs after those that read a key.

**Two versions on one page:** a store of a 5.x copy and an element of a 6.0 copy do not see each other. Update all packages that bring their own jods at the same time.

## 2. `diff()` is in `jods/diff`

```diff
-import { diff, json } from "jods";
+import { json } from "jods";
+import { diff } from "jods/diff";
```

The type `DiffResult` still comes from `jods` too.

## 3. Private data: import the filter

```diff
 import { persist } from "jods/persist";
+import { filter } from "jods/persist/filter";

 persist(localStorage, user, {
   key: "user",
-  denyList: ["password"],
+  filter: filter({ denyList: ["password"] }),
 });
```

`allowList`, `sensitiveKeys` and `persistenceFilter` go into `filter({ ... })` in the same way. If a store has `NEVER_PERSIST` or `ALWAYS_PERSIST`, use `filter: filter()`. `NEVER_PERSIST` without it is an error, also when you set it later: then nothing is saved and `onError` is called. `ALWAYS_PERSIST` alone does nothing and says nothing.

```diff
 import { sync } from "jods/sync";
+import { protect } from "jods/sync/protect";

-sync(socket, user, { sensitiveKeys: ["token"] });
+sync(socket, user, { protect: protect({ sensitiveKeys: ["token"] }) });
```

`allowKeys` and `allowPaths` go into `protect({ ... })` too. The option `filter` of `sync()` is still your own function.

`jods/persist/local` keeps `include` and `exclude`. Nothing changes there.

## 4. Entries of `history()` have no `diff`

```diff
-console.log(h.entries[i].diff);
+console.log(diff(h.entries[i - 1].state, h.entries[i].state)); // diff from "jods/diff", i > 0
```

Undo, redo, typing and `throttleMs` work as before.

## 5. `jods/sync`: what is deleted stays deleted

When one person deletes a card while another one changes its title, 5.x brought back half of the card: `{ c: { title: "b" } }`. In 6.0 the card stays deleted.

So a change inside an object that is not there is dropped. **A client that starts with `store({})` must get the whole state first:**

```js
const s = store({});
patch(s, await loadState()); // the whole state, without __old and __new
sync(socket, s);
```

A server or relay that keeps its own `store({})` and calls `patch()` with each message needs the same. Update server and clients together: until every one has 6.0, half items can still come back.
