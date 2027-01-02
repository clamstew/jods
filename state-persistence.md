# 💾 State Persistence

> `persist()` keeps a store after a reload. It loads what was saved, and then saves after every change. You never call "save".

```js
import { store } from "jods";
import { persist } from "jods/persist/local";

const settings = store({ theme: "light", fontSize: 16 });
persist(settings, "app-settings");

settings.theme = "dark"; // still dark after a reload
```

## Which one do I need? {#which-one}

Start with `jods/persist/local`. Use the full `jods/persist` for what only it can do.

| | `jods/persist/local` | `jods/persist/session` | `jods/persist/indexeddb` | `jods/persist` |
| --- | --- | --- | --- | --- |
| Saves in | `localStorage` | `sessionStorage`, until the tab closes | IndexedDB, for more data | Any storage, also [your server](https://jods.run/storage-adapters.md) |
| Call | `persist(store, "key")` | `persist(store, "key")` | `await persist(store, "key")` | `persist(localStorage, store, { key })` |
| Saved objects | [merged into your start value](#merge) | merged | merged | replace your start value |
| Two tabs | [keep each other's changes](#two-tabs-with-jodspersistlocal) | each has its own data | the last save wins | the last save wins |
| Choose what is saved | `include`, `exclude`: top-level keys | the same | the same | nested keys too, or your own function |
| `version`, `migrate` | yes | yes | yes | yes |
| `validate` | yes | no | no | yes |
| `onError` | yes | from 4.9 on | from 4.9 on | yes |
| `onSave` | yes | yes | yes | yes |
| Several stores in one key | no | no | no | yes |

**Mind the order:** the small ones take the store first. The full one takes the storage first. See [what each one adds to your app](https://jods.run/bundle-size.md#adds).

## What is saved {#what-is-saved}

- **Values are saved as JSON.** A `Date` comes back as text, `NaN` as `null`, and a `Map` or `Set` as `{}`.
- **`computed()` values are not saved.** They are worked out again.
- **A key that is deleted or `undefined` is not saved,** so after a reload it has its start value again. Use `null` for "nothing".
- **Changes are saved together,** after 100 ms without a change. `debounceMs` sets another time.
- **When the page is closed or hidden,** a waiting change is saved at once. That is certain only for `localStorage` and `sessionStorage`. `jods/persist/indexeddb` also copies a waiting change to `sessionStorage` on `pagehide`, so the next page of the same tab can recover it if IndexedDB did not finish. That copy is dropped when another tab saved something since. Closing the tab still depends on IndexedDB finishing in time.
- **After the Back button,** the browser can show a page again just as you left it, with its old values. From 4.9.1 on, that page then takes each top-level key that another page saved since, and leaves the others alone. From 6.2.8 on, `jods/persist/session`, `jods/persist/indexeddb` and the full `jods/persist` look once more 200 ms later, so a Back within about 100 ms after a change still sees what the next page saved. In `jods/persist/session` a change that was not saved before the page went away is saved first, and can still replace what the next page saved. A change typed during those 200 ms waits until the look, then is saved. From 6.3.1 on, leaving the page during those 200 ms looks first, then saves. A later edit of the same key stays. Stopping and then clearing storage does not write the data back. A save after stop still lands, unless a key that was stored got cleared. `jods/persist/indexeddb` and the full `jods/persist` also wait with a change typed during those 200 ms. `jods/persist/local` follows other pages all the time.
- **The keys `__proto__`, `constructor` and `prototype`** are skipped when loading.
- **Symbol keys are not saved,** including a key named like `Symbol(jods.neverPersist)`.
- **Do not save passwords or tokens.** Every script on the page can read them.

## Saved objects are merged into your start value {#merge}

This is how the three small versions load data:

```js
const map = store({ position: { x: 1, y: 1 } });

// Saved earlier: { "position": { "y": -1 } }
persist(map, "map");
map.position; // { x: 1, y: -1 }
```

That is handy for new settings: they get their start value, also for people with older data. But if someone **deletes a key inside an object** and your start value has that key, it is back after a reload. Start such an object empty, or use a list. Lists are never mixed: the saved list replaces yours.

The full `jods/persist` replaces the whole object, so here `position` would be `{ y: -1 }`. In both, a top-level key that was not saved keeps its start value.

## Options of the small versions {#lean-local-and-session-helpers}

```js
persist(settings, "app-settings", {
  exclude: ["draft"],
  version: 2,
  migrate: old => ({ ...old, fontSize: old.textSize ?? 16 }),
});
```

| Option | What it does |
| --- | --- |
| `key` | The name in the storage, if you give only options. You can also pass it as the second argument. `"jods"` by default |
| `include`, `exclude` | Top-level keys to save, or to leave out |
| `version`, `migrate` | `migrate(old)` runs when the saved version is another one, and returns the new data. Without it, the store starts fresh |
| `debounceMs` | How long to wait before saving. 100 by default, 0 saves at once |
| `validate` | Only in `jods/persist/local`: see below |
| `onError` | `(error) => void`. A save failed, for example because the storage is full, or `migrate` threw. See [Error handling](#error-handling) |
| `onSave` | `() => void`. A save worked. Use it to take away a warning that `onError` showed. Write to another store: `onSave: () => (settings.savedAt = Date.now())` on the store that is saved would save forever |
| `dbName`, `storeName` | Only in `jods/persist/indexeddb`. `"jods"` and `"persist"` by default |

`persist()` returns a function that saves a waiting change and then stops. Call it when an element or view that made its own store goes away. Otherwise the store stays in memory: about 2 to 3 kB for a small one with `jods/persist/local`, about 8 kB with `jods/persist/session` or `jods/persist/indexeddb`. The full `jods/persist` does not hold it. If the browser blocks storage, `persist()` does nothing and your app works as usual.

### Check what was saved {#validate-local}

Saved data can be older than your app, or damaged. Then a list can suddenly be a text, and `render()` breaks. With `validate`, `jods/persist/local` loads only what your app can use:

```js
persist(todos, "todos", {
  validate: data => Array.isArray(data.items),
});
```

If it returns `false` or throws, nothing is loaded and the store keeps its own values. The next save copies the old data to `<key>.backup`, or to `<key>.backup2` when there is a backup already. With zod: `validate: data => Schema.safeParse(data).success`.

- **New fields:** make them optional in the check, or add them in `migrate`. Otherwise all older data is rejected
- **The check gets the saved JSON.** A date is text there, and `version` is in it too
- **Only look at the data.** Do not change it or the store in `validate`
- **The backup needs room.** If the storage is too full for it, new changes are not saved either

### Two tabs with `jods/persist/local` {#two-tabs-with-jodspersistlocal}

When two tabs use the same storage key, `jods/persist/local` keeps both tabs' changes:

- What only the other tab changed, this tab takes after the other tab saves. What was deleted there is deleted here too.
- What this tab changed stays and is saved. Text that is not saved yet is not replaced.
- From 4.9 on, this also works inside one list or object: one tab types in an item, and the other adds, changes or removes another one. jods compares the items by their place in the list. Before 4.9, it only worked for different top-level keys.
- If both tabs changed the same place before one saw the other's save, the last save wins for the whole top-level key. That is so when both change one item, when both add an item, and when one tab adds, removes or moves an item in front of the one that the other changes. It is also so when both make an item with the same new `id`: otherwise one list could get two items with one `id`.
- The browser does not lock `localStorage`. If two tabs save within about a millisecond of each other, for example from the same timer, one of the two saves can be lost, even for different keys. When a tab closes or reloads with an unsaved change, this can happen up to about 15 milliseconds apart. A very large list needs more time: with 10,000 items, it can happen up to a few hundred milliseconds apart.

Keys that `include` or `exclude` leaves out are not shared. A tab does not take data that was saved with another `version`. From 4.6 on, it copies that data to `<key>.backup` before its own next save, or to `<key>.backup2` when there is a backup already. If another tab clears the storage, this tab keeps its values and saves them all again on its next change.

Before you use it in an app that people open in two tabs:

- Use the same `include` and `exclude` in every tab, or another key. A key that one tab leaves out is removed from storage when that tab saves, and then from the other tab.
- Keep out what belongs to one tab, such as the open item or a busy flag: put it in `exclude` or in another store. Otherwise it follows the other tab.
- Do not save a value that follows from other values, such as a total. Two tabs can change different items, and then the saved total belongs to only one of them. Make it a `computed()`: that is not saved, but worked out again.
- Do not count to get an `id`, as in `id: s.nextId++`: two tabs can then make two items with the same `id`. In one top-level key, one of the two is usually lost. In two top-level keys, both stay. Use `crypto.randomUUID()`.
- Each key of an object is a place of its own. Of two values that belong together, such as `from` and `to`, one can come from each tab: check them where you use them. An item of a list is never mixed.
- Do not let each tab insist on its own value for one key. The tabs would answer each other forever.
- You can use `jods/persist/local` with `jods/sync` on the same store. While `sync()` is active, `persist/local` still writes to `localStorage` but ignores values that other tabs stored, both on storage events and when saving, so the server is the only cross-tab path. The full `jods/persist` never takes from other tabs: `persist(localStorage, store, { key })`.
- A tab that still runs jods 4.1 or older overwrites the whole value until it is closed or reloaded. Keys that only your new version has are then removed, also from an open new tab, so code such as `state.settings.font` can throw there.

## IndexedDB {#lean-indexeddb-helper}

Loading takes a moment here, so wait for it before you change the store:

```js
import { store } from "jods";
import { persist } from "jods/persist/indexeddb";

const notes = store({ list: [] });
await persist(notes, "notes", { dbName: "my-app", storeName: "state" });
```

jods makes the database and the object store when they are missing. If your own code has the same database open, close that connection on its `versionchange` event, or the upgrade waits.

## The full `jods/persist` {#basic-usage}

```js
import { store } from "jods";
import { persist } from "jods/persist";
import { filter } from "jods/persist/filter";

const settings = store({ theme: "light", fontSize: 16, draft: "" });

persist(localStorage, settings, {
  key: "app-settings",
  filter: filter({ denyList: ["draft"] }),
  onError: (error, operation) => console.error(operation, error),
});
```

The first argument can be `localStorage`, `sessionStorage` or a [storage adapter](https://jods.run/storage-adapters.md). When the storage is async, `persist()` returns a promise: `await` it before you change the store.

### Options {#configuration-options}

| Option | What it does |
| --- | --- |
| `key` | The name in the storage. `"jods"` by default, so set it |
| `filter` | `filter({ denyList, allowList, sensitiveKeys, persistenceFilter })` from `jods/persist/filter`. Without it, those old options throw, and so does a store marked with `NEVER_PERSIST` |
| `partial` | `(state) => part`: save what this returns |
| `version`, `migrate` | `migrate(old)` runs when the saved version is another one. Read it from `old.version` |
| `validate` | `(state) => boolean` or `{ valid, message }`. `false` loads nothing |
| `debounceMs` | Save when there was no change for this long. 100 by default |
| `throttleMs` | Save at this interval, also while changes keep coming |
| `loadOnlyMode` | Load, but never save |
| `onError` | `(error, operation) => void`, with `"load"` or `"save"` |
| `onSave` | `() => void`. A save worked |
| `serialize`, `deserialize` | Your own format instead of JSON |

### Choose nested keys {#selective-persistence}

Import `filter` from `jods/persist/filter` when some keys must stay out of storage. `allowList`, `denyList` and `sensitiveKeys` also take paths:

```js
import { filter } from "jods/persist/filter";

persist(localStorage, userStore, {
  key: "user",
  filter: filter({
    allowList: ["name", "settings.theme"],
    sensitiveKeys: ["token"],
  }),
});
```

- `"token"` in `sensitiveKeys` or `denyList` matches that key at any depth.
- `"user.token"` matches one path. For an array, `"users.token"` and `"users.*.token"` both mean the token of every item. `*` stands for one level: an array index or any object key. You can't pick out a single item.
- `allowList: ["user"]` keeps everything in `user`. `allowList: ["user.name"]` keeps only the name.
- `persistenceFilter` runs for every key, including keys inside array items. `path` leaves out array indexes. If your filter lists what to keep, check `path[0]` first, or it drops the contents of the items.
- A store marked with `NEVER_PERSIST` needs `filter` too. Without it, `persist()` throws and saves nothing.

### Change the shape of your data {#versioning-and-migrations}

Raise `version`, and turn old data into the new shape step by step:

```js
persist(localStorage, appStore, {
  key: "app-state",
  version: 3,
  migrate: old => {
    const from = Number(old.version ?? 1); // none when you saved without a version
    const next = { ...old };
    if (from < 2) next.theme ??= "light";
    if (from < 3) next.preferences = { fontSize: next.fontSize };
    return next;
  },
});
```

### Check with a schema {#data-validation}

```js
import { j } from "jods/zod";

const Settings = j.object({
  theme: j.enum(["light", "dark"]),
  fontSize: j.number().min(8).max(32),
});

persist(localStorage, settings, {
  key: "app-settings",
  validate: state => Settings.safeParse(state).success,
});
```

### Several stores in one key {#multiple-stores}

```js
persist(localStorage, [userProfile, appSettings], { key: "app-data" });
```

The stores must not share a top-level key. If both have `name`, for example, only the last store's `name` is saved. Give it another name in the store where it is new. If your app is already live with both, rename it in the first store, because the saved value is that of the last one. Or call `persist()` once for each store, with its own `key`: what is saved under the old key is not loaded then.

### Look, clear and ask {#helper-functions}

```js
import { clearPersisted, getPersisted, isPersisted } from "jods/persist";

getPersisted(localStorage, "app-state"); // the saved data
clearPersisted(localStorage, "app-state"); // removes it, and its backups
isPersisted(settings); // is this store being saved?
```

To sign someone out, first call the function that each `persist()` on that key returned, then `clearPersisted()`. In that order nothing is written again.

## When something goes wrong {#error-handling}

- **Data that can't be loaded is kept.** If it is cut off, or `migrate` or `validate` fails, it stays in storage. The first change in the app copies it to `<key>.backup` before saving. The first backup is never replaced. From 6.2 on, a later one goes to `<key>.backup2`, which holds the latest. The small versions do the same, only `jods/persist/session` keeps just the first. There, a new `version` without `migrate` starts fresh and makes no backup.
- **If a save fails,** for example because the storage is full, your app keeps working and the next change tries again. The full version calls `onError(error, "save")`, and the small versions call `onError(error)`: `jods/persist/local` from 4.8 on, `jods/persist/session` and `jods/persist/indexeddb` from 4.9 on. Without `onError`, the first error goes to the console. The full version, `session` and `indexeddb` do the same when loading fails. If the browser blocks the storage, the small versions do nothing and say nothing.
- **If a save works,** `onSave()` runs. Use it with `onError` so a line such as "Not saved" can go away: `persist(todos, "todos", { onError: () => (page.warning = "Not saved"), onSave: () => (page.warning = "") })`, with `page` as a store that is not saved. If `onSave` throws, the save still counts as done: the error goes to the console, and `onError` is not called.
- **If storage can't be read at all,** for example because a server is down, `jods/persist` saves nothing until a read works. A store that has already read this key keeps saving.
- **Nothing is written until the app changes the store,** or until a filter or `migrate` changes what was loaded.

**Changes while async data is loading** are put back on top of it. An object is merged key by key, and items added to the end of a list go after the stored ones. Any other change to a stored list is lost. So do not put a text such as "Loading…" into a saved store: `await persist()` first.

Only one save runs at a time. After 30 seconds, the next one no longer waits for it. Give `createAPIStorage` a `timeout`, so that a late save cannot overwrite newer data.

## With undo

Call `persist()` first and `history()` after it, and `await` async storage. Otherwise loading counts as a change, and undo can go back to the empty start values.

## Keep open tabs the same

`jods/persist/local` does that by itself. With the full `jods/persist`, also call `syncWithBroadcastChannel(store, "my-channel")` from [`jods/sync`](https://jods.run/sync/framework-integration.md).

## React and Preact {#framework-integration}

Call `persist()` next to the store, outside your components. It needs no hook:

```js
// settings.js
import { store } from "jods";
import { persist } from "jods/persist/local";

export const settings = store({ theme: "light" });
persist(settings, "settings");
```

`usePersist` from `jods/react` or `jods/preact` does the same as the full `jods/persist`, after the first render, and tells you when it is done:

```jsx
import { useJods, usePersist } from "jods/react";
import { settings } from "./settings";

function App() {
  const { theme } = useJods(settings);
  const { isLoading, error } = usePersist(localStorage, settings, {
    key: "settings",
  });
  if (isLoading) return <p>Loading…</p>;
  return (
    <button onClick={() => settings.theme = "dark"}>
      {error ? "Not saved" : theme}
    </button>
  );
}
```

Use one of the two, not both. Call `usePersist` in a component that stays on the page. Changes made after it is removed are not saved, and when it comes back, it loads the older data over them.

## On a server {#server-side-rendering-ssr}

Saving is for the browser. On a server, the small versions do nothing, and `usePersist` waits until the page runs in the browser. There is no storage of a browser there, also not in Node 25, which has a `localStorage` of its own. So write:

```jsx
usePersist(typeof window === "undefined" ? null : localStorage, settings, {
  key: "settings",
});
```

The server draws the page with your start values, and the saved ones appear a moment later. With `usePersist`, `isLoading` is `true` on the server and on the first render in the browser (React and Preact), so `if (isLoading)` hydrates without a mismatch. If you want the server HTML to show your start values instead of the loading line, leave out `if (isLoading)`. With `persist()` next to the store, the first browser render may not match the server, and React warns about hydration: use `usePersist` there. A date or a random number in the first render gives the same warning.

**Never put one visitor's data into a store that is made in a module on the server.** All visitors share that store. [In React Router and Remix](https://jods.run/guides/remix-react-router.md#server)
