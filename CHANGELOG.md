# jods

## 7.0.0

### Major Changes

- [#770](https://github.com/clamstew/jods/pull/770) [`da6f7ac`](https://github.com/clamstew/jods/commit/da6f7ac773b733744cac235ebecef9f84dbc1b44) Thanks [@clamstew](https://github.com/clamstew)! - Version 7: one counter in the core instead of lists of listeners. Compared with 6.3.1, the store is about 0.46 kB smaller (gzip), and a page with elements and templates about 0.31 kB. [Upgrading to version 7](https://jods.run/upgrading) has every difference with an example.
  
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

### Minor Changes

- [#770](https://github.com/clamstew/jods/pull/770) [`ea7d2ab`](https://github.com/clamstew/jods/commit/ea7d2abdfc2974a743d48b74c579c6c2406a1794) Thanks [@clamstew](https://github.com/clamstew)! - `batch(fn)` and `beginBatch()` no longer take a store. One batch covers every store written in it.
  
  Before:
  
  ```js
  batch(cart, () => {
    cart.items = [];
  });
  beginBatch(cart);
  ```
  
  After:
  
  ```js
  batch(() => {
    cart.items = [];
  });
  beginBatch();
  ```

### Patch Changes

- [#770](https://github.com/clamstew/jods/pull/770) [`45b1bb2`](https://github.com/clamstew/jods/commit/45b1bb237760026bd0be5245de6871fcdbb0e76d) Thanks [@clamstew](https://github.com/clamstew)! - A subscriber that writes what it reads now runs once when it is attached, as in version 6. What it writes in that first run does not call it again.

- [#770](https://github.com/clamstew/jods/pull/770) [`bc92825`](https://github.com/clamstew/jods/commit/bc92825278af5f9f0a14d6b971a341a05ae8927c) Thanks [@clamstew](https://github.com/clamstew)! - `jods/batch` now has a development build. Calling `batch(store, fn)` there throws `TypeError: batch() takes only a function: use batch(fn)`. The production build stays 0 B.

- [#770](https://github.com/clamstew/jods/pull/770) [`a014450`](https://github.com/clamstew/jods/commit/a01445068a019adbd14cf027c4ab8e997068b90c) Thanks [@clamstew](https://github.com/clamstew)! - Published development builds of `jods` and `jods/web` now warn about non-serializable values nested in the initial state passed to `store()`.

- [#770](https://github.com/clamstew/jods/pull/770) [`0662362`](https://github.com/clamstew/jods/commit/0662362cc46351ed5614bb3b4459a35b547707aa) Thanks [@clamstew](https://github.com/clamstew)! - Development checks now warn once per kind of non-serializable value in each store creation or write. The warning shows the first path and how many more values have the same problem.

- [#770](https://github.com/clamstew/jods/pull/770) [`3de0068`](https://github.com/clamstew/jods/commit/3de006825bc283c20ac3c43f1ef1281519c55a61) Thanks [@clamstew](https://github.com/clamstew)! - Remove the unused `JodsStoreLike` type from `jods/element`. Stores no longer have `subscribe()`.

- [#770](https://github.com/clamstew/jods/pull/770) [`9f2f28b`](https://github.com/clamstew/jods/commit/9f2f28bc5343740440cda9943c1b13f8a4388cd9) Thanks [@clamstew](https://github.com/clamstew)! - In development, `jods/element` warns when a class still has 6.x `store =`, `stores =`, or `static hydrate = true`, and says what to write in 7.0. Production stays silent.

- [#770](https://github.com/clamstew/jods/pull/770) [`4782f2c`](https://github.com/clamstew/jods/commit/4782f2ca96d51baa765e87b57c4688395bac6cc8) Thanks [@clamstew](https://github.com/clamstew)! - In development, the 6.x `store =` warning fires only when that field holds a jods store that `render()` did not read. A working field named `store` stays quiet. `static hydrate = true` still warns.

- [#770](https://github.com/clamstew/jods/pull/770) [`ef81870`](https://github.com/clamstew/jods/commit/ef81870d73c948cf538d2fb6bc6c58bc8005a8fb) Thanks [@clamstew](https://github.com/clamstew)! - If inspecting a store's initial state on first use throws, every later interaction retries the inspection. Once it succeeds, the store copies frozen nested objects and links nested stores.

- [#770](https://github.com/clamstew/jods/pull/770) [`a9394e3`](https://github.com/clamstew/jods/commit/a9394e3467eb8e99382067555bea9b1779a51b53) Thanks [@clamstew](https://github.com/clamstew)! - The `history()` docs no longer say `batch(notes, fn)` makes one undo step. One turn of your code is already one step. `batch(fn)` runs `fn`, then flushes every store.

- [#770](https://github.com/clamstew/jods/pull/770) [`8485884`](https://github.com/clamstew/jods/commit/84858843fe9d0d57351a21c033c65d22bd492c13) Thanks [@clamstew](https://github.com/clamstew)! - Warn in development when `jods/html` gets an object for `class=` or `style=`, which becomes `[object Object]`. Production stays 0 B.

- [#770](https://github.com/clamstew/jods/pull/770) [`edab1a2`](https://github.com/clamstew/jods/commit/edab1a293626f4d04f12210842b51ce836fd385d) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html` falls back from a keyed cross-swap when a row cannot be patched or the next row has left the parent.

- [#770](https://github.com/clamstew/jods/pull/770) [`aadc23a`](https://github.com/clamstew/jods/commit/aadc23a5de707c6cf82096de32fe2a7f3305dc5b) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html` now has a development build, so the class and style object warning reaches apps that load the package in development. Production stays 0 B.

- [#770](https://github.com/clamstew/jods/pull/770) [`3d7a539`](https://github.com/clamstew/jods/commit/3d7a53907a1c9d5bbf48f3a8dabed79debf1b6e1) Thanks [@clamstew](https://github.com/clamstew)! - `HtmlValue` event handlers see every event in `HTMLElementEventMap`. Before, fields such as `e.deltaY`, `e.touches`, and `e.clipboardData` needed an annotation. After, those fields compile, and a typing mistake is still a type error. `e.target.value` still compiles.

- [#770](https://github.com/clamstew/jods/pull/770) [`4ddabea`](https://github.com/clamstew/jods/commit/4ddabea32c78ab0f58ab0eb93df45b4ef07451fd) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html/hydrate` keeps an element that was a hole when that element is hydrated into another root, and a `<tr>` hydrated into a `<div>` does not keep a manual `<tbody>`.

- [#770](https://github.com/clamstew/jods/pull/770) [`3a31fa3`](https://github.com/clamstew/jods/commit/3a31fa3d00b8a8156bf80f066bde0c8880295c70) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html/hydrate` keeps the marks of an outer pass when a setter hydrates another root in the middle of it, so an app node is not taken for a static element. A Symbol used as text still shows as `Symbol(description)` instead of throwing.

- [#770](https://github.com/clamstew/jods/pull/770) [`97209df`](https://github.com/clamstew/jods/commit/97209df1fcf5773b8241f0ebcbc4d95199704dc5) Thanks [@clamstew](https://github.com/clamstew)! - When two `i18n()` language keys differ only by case, an exact match wins. A tag that matches neither spelling uses the first key that was named.

- [#770](https://github.com/clamstew/jods/pull/770) [`485ef34`](https://github.com/clamstew/jods/commit/485ef34b88b78b01a4f79510a9e1eb7df3c894c1) Thanks [@clamstew](https://github.com/clamstew)! - `i18n()` keeps typed keys when every language is a lazy loader. Before, `Known` became `never` and `t("hello")` failed `tsc --strict`. After, keys come from the loader return types, or `string` when those types are not known.

- [#770](https://github.com/clamstew/jods/pull/770) [`913e559`](https://github.com/clamstew/jods/commit/913e559a96b3061d9d0b9811ad458bbc62456f6e) Thanks [@clamstew](https://github.com/clamstew)! - `i18n()` unwraps a lazy language from a module namespace, a CommonJS interop object, or a loader whose only key is `default`. A text key named `default` stays a text. A module with only named exports keeps those texts.

- [#770](https://github.com/clamstew/jods/pull/770) [`0bb0b9a`](https://github.com/clamstew/jods/commit/0bb0b9a0f5459eed4a948c7621b58d669d23b79f) Thanks [@clamstew](https://github.com/clamstew)! - `i18n()` unwraps only a real module namespace, matches language tags without regard to case, and falls back to the language name when `Intl` rejects a tag. Before, a lazy bundle with a `default` key, `pt-br` vs `pt-BR`, or `en-INVALID!!!` failed. After, those three cases work.

- [#770](https://github.com/clamstew/jods/pull/770) [`ea05b05`](https://github.com/clamstew/jods/commit/ea05b05b0cccb485804fdd61b73eb39d9c5e2d28) Thanks [@clamstew](https://github.com/clamstew)! - `i18n()` checks a locale with `Intl` once, and again when the locale changes. Before, every `t()` call built an `Intl.NumberFormat`.

- [#770](https://github.com/clamstew/jods/pull/770) [`2a254d6`](https://github.com/clamstew/jods/commit/2a254d60010f6b1d9bb518f7e0ff927adfd39eb6) Thanks [@clamstew](https://github.com/clamstew)! - Warn in development when a Light DOM element uses `<slot>` or a `slot` attribute, where slots do not project. Production stays 0 B.

- [#770](https://github.com/clamstew/jods/pull/770) [`107511f`](https://github.com/clamstew/jods/commit/107511f5619345bda871581e059ffec2fc4f9b88) Thanks [@clamstew](https://github.com/clamstew)! - If `persist()` cannot copy a damaged saved line to `<key>.backup`, it reports that through `onError` and does not write over the damaged line on the next change.

- [#770](https://github.com/clamstew/jods/pull/770) [`810af32`](https://github.com/clamstew/jods/commit/810af329152857a1902f901d9621dc332d52eac9) Thanks [@clamstew](https://github.com/clamstew)! - If reading `<key>.backup` throws, `persist()` reports that and keeps loading the other saved lines. A damaged storage event does not throw.

- [#770](https://github.com/clamstew/jods/pull/770) [`dcd4b7d`](https://github.com/clamstew/jods/commit/dcd4b7dd09268dcd9b2ae142fd2452edd92f8897) Thanks [@clamstew](https://github.com/clamstew)! - An allowed write stays when a concurrent later write is refused. The earlier change is kept until the server has decided about the later one, and it is sent again if that later write is refused.

- [#770](https://github.com/clamstew/jods/pull/770) [`fcc0d51`](https://github.com/clamstew/jods/commit/fcc0d518221925d6fb3b45b29083e881a7c5591d) Thanks [@clamstew](https://github.com/clamstew)! - Undo still works when a write during load loses a same-millisecond tie. `persist()` without `sync()` does not keep every overwritten write. Two tabs that write before the first server answer keep the allowed value when a later write is refused. A refused write after a delete does not bring the old value back.

- [#770](https://github.com/clamstew/jods/pull/770) [`a36c3b5`](https://github.com/clamstew/jods/commit/a36c3b5e7bbcc868b36dccc5d1060c4e754dd0a6) Thanks [@clamstew](https://github.com/clamstew)! - If a saved `jods/live` line is damaged, `persist()` keeps a copy under `key.backup`, reports it, and does not write over that line until something changes. A damaged line from another tab is reported and does not throw.

- [#770](https://github.com/clamstew/jods/pull/770) [`47c92f5`](https://github.com/clamstew/jods/commit/47c92f57c43810034f2e774cb22f930e4d9dcab2) Thanks [@clamstew](https://github.com/clamstew)! - A saved `jods/live` line with a bad `done` list, or with `{}`, is backed up and reported. `onError` hears an Error, and a throw from `onError` does not stop the other saved lines.

- [#770](https://github.com/clamstew/jods/pull/770) [`cf239f5`](https://github.com/clamstew/jods/commit/cf239f5ff008d2b1074570fad93f01e0180ac242) Thanks [@clamstew](https://github.com/clamstew)! - A saved `jods/live` line that throws while it is read or applied is copied to `key.backup` and reported through `onError`. The storage handler does not throw.

- [#770](https://github.com/clamstew/jods/pull/770) [`c888326`](https://github.com/clamstew/jods/commit/c888326238d5c3fed6df625ed4bd33c7db137ecb) Thanks [@clamstew](https://github.com/clamstew)! - The development build of `jods/live` no longer warns that a store is used with both `jods/persist` and `jods/live`. Only `jods/live` remains.

- [#770](https://github.com/clamstew/jods/pull/770) [`eb6c33c`](https://github.com/clamstew/jods/commit/eb6c33c378f75c48faea73e1004f0d0601986e2a) Thanks [@clamstew](https://github.com/clamstew)! - A tab keeps its earlier write when a later write is refused before the first answer from the server.

- [#770](https://github.com/clamstew/jods/pull/770) [`ff94044`](https://github.com/clamstew/jods/commit/ff9404458385225dd863deeb7016f0efd5a9913b) Thanks [@clamstew](https://github.com/clamstew)! - When a shared list has no ids, a change writes the whole list if its JSON changed. Two tabs that reorder it at the same time keep each row once.

- [#770](https://github.com/clamstew/jods/pull/770) [`13159ab`](https://github.com/clamstew/jods/commit/13159ab1cd0aea7b2226feb25edef01d6516ac3b) Thanks [@clamstew](https://github.com/clamstew)! - If `persist()` cannot copy a damaged saved line, it keeps that line and still saves later changes, including after storage is cleared and when there are many saved keys. A damaged line whose backup write works is dropped on the next save, even when an earlier backup is already there.

- [#757](https://github.com/clamstew/jods/pull/757) [`0075e58`](https://github.com/clamstew/jods/commit/0075e5897b33b84d2f6a879cf67212a2d6ac8197) Thanks [@clamstew](https://github.com/clamstew)! - A change made while `persist()` is reading saved lines, including when the page comes back from the cache, is kept. A change made just before the page is hidden is saved.

- [#770](https://github.com/clamstew/jods/pull/770) [`3ba8070`](https://github.com/clamstew/jods/commit/3ba8070cd0aaf489a9cbe93558dd2d7aecb7772e) Thanks [@clamstew](https://github.com/clamstew)! - `persist()`, `sync()`, and `serve()` of `jods/live` accept a nested store object such as `store.user`. Before, those calls were type errors even though they work at runtime. After, they take an object. A number is still an error.

- [#770](https://github.com/clamstew/jods/pull/770) [`ae48399`](https://github.com/clamstew/jods/commit/ae483999cdbe84a4c48eae82a2e97b8ee67e77a9) Thanks [@clamstew](https://github.com/clamstew)! - `persist()` types `onError` as `(error: Error) => void`. `serve()` still types it as `unknown`.

- [#770](https://github.com/clamstew/jods/pull/770) [`cad45de`](https://github.com/clamstew/jods/commit/cad45de061880522e57a268e2b6f9aba86d6246b) Thanks [@clamstew](https://github.com/clamstew)! - `jods/live` and `jods/live/server` are a little smaller. Saving and sharing work as before.

- [#770](https://github.com/clamstew/jods/pull/770) [`f91c975`](https://github.com/clamstew/jods/commit/f91c975432aa2e7a8a6e0750a58458f19524e821) Thanks [@clamstew](https://github.com/clamstew)! - A refused write no longer hides an earlier allowed write from the same tab when the refused one is heard first.

- [#770](https://github.com/clamstew/jods/pull/770) [`e579cf7`](https://github.com/clamstew/jods/commit/e579cf7718595b2abc5c8cdf1297560a77bb38c6) Thanks [@clamstew](https://github.com/clamstew)! - A write that the server refuses is gone from the other tabs and from what `persist()` saved. Those tabs drop that exact change, also after a reload.

- [#770](https://github.com/clamstew/jods/pull/770) [`69c0c6f`](https://github.com/clamstew/jods/commit/69c0c6fcf8005e5806d79a14fb03510366673cc9) Thanks [@clamstew](https://github.com/clamstew)! - A tab keeps its own allowed write when a later write from the same tab is refused.

- [#770](https://github.com/clamstew/jods/pull/770) [`bd4cc45`](https://github.com/clamstew/jods/commit/bd4cc45cbd72c13346d980b6899539ffcb4345db) Thanks [@clamstew](https://github.com/clamstew)! - `persist()` copies a saved line that is not a saved shape, such as `{"of":123}`, to `<key>.backup` before it writes over that line.

- [#770](https://github.com/clamstew/jods/pull/770) [`74c43eb`](https://github.com/clamstew/jods/commit/74c43ebcfedf14a58b69e8aaea9e4e0ea7e46eae) Thanks [@clamstew](https://github.com/clamstew)! - `persist()`, `sync()`, and `serve()` of `jods/live` take a `Store`, not a plain object. Before, `sync({ a: 1 }, "/live")` compiled and then crashed. After, TypeScript rejects a plain object.

- [#770](https://github.com/clamstew/jods/pull/770) [`b708ed6`](https://github.com/clamstew/jods/commit/b708ed63a8ca0940be4130898b342976da781885) Thanks [@clamstew](https://github.com/clamstew)! - Iterate watcher sets with for-of in engine `each()` instead of `Set.prototype.forEach` to avoid per-flush callback closure allocations.

- [#770](https://github.com/clamstew/jods/pull/770) [`6184e38`](https://github.com/clamstew/jods/commit/6184e3875bb915cd7c1aeeba03cc342db6be1f5d) Thanks [@clamstew](https://github.com/clamstew)! - Speed up clearing lists to empty in `jods/html` and `jods/list` by clearing dedicated list parents in one DOM operation instead of removing each row individually.

- [#770](https://github.com/clamstew/jods/pull/770) [`ad42cf6`](https://github.com/clamstew/jods/commit/ad42cf6e8376f37953c44705c32b85fd50818caf) Thanks [@clamstew](https://github.com/clamstew)! - Speed up keyed list reconciliation in `jods/html` and `jods/list` by adding a 4-pointer head/tail cross-swap, zero-copy `flat()` for Result arrays, and in-order and 2-node swap fast paths in `reconcileList()`.

- [#770](https://github.com/clamstew/jods/pull/770) [`e8d079a`](https://github.com/clamstew/jods/commit/e8d079af314a866db06f5e39f4fdb83f72e31d47) Thanks [@clamstew](https://github.com/clamstew)! - Initial store state is now inspected on first use instead of eagerly inside `store()`. Errors from throwing proxies or traps, frozen-object copies, and nested-store linking now happen at the first interaction with the store rather than during `store()`.

- [#770](https://github.com/clamstew/jods/pull/770) [`2a8b569`](https://github.com/clamstew/jods/commit/2a8b569234475854e584a6e7607072f0adfa567f) Thanks [@clamstew](https://github.com/clamstew)! - Speed up store writes, subscriber fan-out, and flush scheduling by skipping primitives in contains(), coalescing flush microtasks, reusing empty read logs, and fast-pathing link(), flush(), ask(), and changed().

- [#770](https://github.com/clamstew/jods/pull/770) [`24f260b`](https://github.com/clamstew/jods/commit/24f260b0540740583971f3eed5626fe5e09b69b0) Thanks [@clamstew](https://github.com/clamstew)! - `jods/stream` now has a development build. It uses the development `batch()`, so `batch(store, fn)` throws `TypeError: batch() takes only a function: use batch(fn)`. The production build stays 0 B.

- [#770](https://github.com/clamstew/jods/pull/770) [`accde8c`](https://github.com/clamstew/jods/commit/accde8c237e23afb07b48a1600970b49e82a935f) Thanks [@clamstew](https://github.com/clamstew)! - `jods/history` is smaller. A history turn assigns its fields in the constructor, so the build does not emit class-field helpers.

- [#770](https://github.com/clamstew/jods/pull/770) [`b023dc2`](https://github.com/clamstew/jods/commit/b023dc21cae5233b4da6ccd05e374e60919a813f) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html`, `jods/html/hydrate`, `jods/list`, and a page that uses them are a few gzip bytes smaller. The clear and keyed swap paths stay.

## 6.3.1

### Patch Changes

- [#755](https://github.com/clamstew/jods/pull/755) [`72ecb12`](https://github.com/clamstew/jods/commit/72ecb12ce25e19af6e1492d173d22c136394af5b) Thanks [@clamstew](https://github.com/clamstew)! - After the Back button, leaving the page during the 200 ms look now loads a late save before a waiting write is saved. A later edit of the same key stays, and `debounceMs: 0` calls `onSave` once after that look. `jods/persist/indexeddb` and the full `jods/persist` keep a late save when someone types during those 200 ms. Stopping and then clearing storage does not write the data back, including when another persist on the same key has also stopped. A save after stop still lands, unless a key that was stored got cleared. Leaving during the look with nothing typed does not block a later save.

## 6.3.0

### Minor Changes

- [#739](https://github.com/clamstew/jods/pull/739) [`5a4381c`](https://github.com/clamstew/jods/commit/5a4381c144aff99ae8f75b153defb8d4876d192f) Thanks [@clamstew](https://github.com/clamstew)! - `persist()` can call `onSave` after a save that worked, next to `onError`. A throw from `onSave` is not a failed save: the error goes to the console, and `onError` is not called. After the Back button, `jods/persist/session`, `jods/persist/indexeddb` and the full `jods/persist` look at storage once more 200 ms later, so a Back within about 100 ms after a change still sees what the next page saved.
  
  Before:
  
  ```js
  const saving = store({ failed: false });
  settings.subscribe(() => (saving.failed = false));
  persist(settings, "settings", { onError: () => (saving.failed = true) });
  ```
  
  After:
  
  ```js
  persist(settings, "settings", {
    onError: () => (page.warning = "Not saved"),
    onSave: () => (page.warning = ""),
  });
  ```

## 6.2.7

### Patch Changes

- [#717](https://github.com/clamstew/jods/pull/717) [`1664599`](https://github.com/clamstew/jods/commit/16645998b8bf4f6c1984ba0e87f41915917dbe58) Thanks [@clamstew](https://github.com/clamstew)! - A focused number field showing `-` now shows 0 when other code writes 0, if the field's handler stored NaN (for example with `valueAsNumber`). If the handler stored 0 for `-` (for example `+e.target.value`), the `-` stays until the next render after the field loses focus.
  
  Before:
  
  ```js
  html`<input type="number" .value=${n} @input=${(e) => (n = e.target.valueAsNumber)} />`;
  // somebody types only "-": the field shows "-" and n is NaN
  // another tab sets n = 0 while the field has focus: the field still shows "-"
  ```
  
  After:
  
  ```js
  html`<input type="number" .value=${n} @input=${(e) => (n = e.target.valueAsNumber)} />`;
  // somebody types only "-": the field shows "-" and n is NaN
  // another tab sets n = 0 while the field has focus: the field shows 0
  ```

## 6.2.6

### Patch Changes

- [#715](https://github.com/clamstew/jods/pull/715) [`5a9f833`](https://github.com/clamstew/jods/commit/5a9f83394cf17add486b8edd5251d3e3a937e008) Thanks [@clamstew](https://github.com/clamstew)! - `.value=${s.n}` in a number field keeps what somebody types while it is that number. Before, `-0.5` became `0.5`, and `1.05` became `15` when something else in the component changed in between.

## 6.2.5

### Patch Changes

- [#713](https://github.com/clamstew/jods/pull/713) [`6164e39`](https://github.com/clamstew/jods/commit/6164e39632dc0636dfa3559c74592f002519ac7c) Thanks [@clamstew](https://github.com/clamstew)! - Two repairs in `jods/html`:
  
  - `.innerHTML=${article.html}` leaves the elements alone when the text is the same as in the last render. Before, it made all of them new at every render if the browser writes the text a little differently, for example `'` for `&[#39](https://github.com/clamstew/jods/issues/39);`, and a selection was gone. The same with `.src` of a frame, which loaded again.
  - A list in the middle of a text, `title="tags: ${s.tags}"`, shows what `push()` added, also in an input.

## 6.2.4

### Patch Changes

- [#709](https://github.com/clamstew/jods/pull/709) [`7e4e181`](https://github.com/clamstew/jods/commit/7e4e18161545d6fba86afb19bf9ad2d1c2eecaa6) Thanks [@clamstew](https://github.com/clamstew)! - `json()` stays right when its result, or a part of it, is put into a store and changed there. After `form.now = json(form.first)` and `form.now.name = "Bob"`, `json(form.first)` said "Bob" too, so a Reset button did not reset.

- [#708](https://github.com/clamstew/jods/pull/708) [`1498459`](https://github.com/clamstew/jods/commit/1498459267626c872ec5b294cd3ba0eebd1edff4) Thanks [@clamstew](https://github.com/clamstew)! - Three repairs in `jods/html`:
  
  - `<select value=${s.city}>` shows and sends the city of the store when its options change in the same render, for example after another country was chosen. Before, it was the first option, because the browser chooses that one itself when the old one goes away. When the store has a city that is not among the options, nothing is chosen, as in the first render.
  - What a person has chosen moves with its option. Before, with a list that puts the last choice first, it was the option that is now at the old place.
  - A list that is used without `.map()`, `` html`<p>${s.tags}</p>` ``, shows what `push()` added.

- [#711](https://github.com/clamstew/jods/pull/711) [`d90710d`](https://github.com/clamstew/jods/commit/d90710d475a9bc5a760081602b182d175375c749) Thanks [@clamstew](https://github.com/clamstew)! - A row that `splice()`, `pop()` or `shift()` took out of a list is still a part of the store: it can be changed and put back, for example when a card moves to another column. Before, the page showed that change, but `json()`, undo and saving did not have it.
  
  ```js
  const [card] = board.cards.splice(0, 1);
  card.column = "done"; // was missing after a reload
  board.cards.splice(3, 0, card);
  ```
  
  What these three give out is not the plain object any more that you once put in, just as `board.cards[0]` never was. So compare an `id` instead of `===`, and take `json(card)` for `structuredClone()` and `postMessage()`.

## 6.2.3

### Patch Changes

- [#702](https://github.com/clamstew/jods/pull/702) [`47af402`](https://github.com/clamstew/jods/commit/47af40201c7a55a912eb808d4ab8c79207732a54) Thanks [@clamstew](https://github.com/clamstew)! - On a server, `persist()` of `jods/persist/local` and `jods/persist/session` does nothing, also with new versions of Node. Node 25 has a `localStorage` and a `sessionStorage` of its own, so both tried to load and save there. They look for `window` first now. A program without a browser that wants to save, for example in Deno, can use `persist(localStorage, store, { key })` from `jods/persist`. A test in Node that puts a `localStorage` of its own there needs a `window` too now, for example `globalThis.window = globalThis`. jsdom has one.

## 6.2.2

### Patch Changes

- [#699](https://github.com/clamstew/jods/pull/699) [`fdd524c`](https://github.com/clamstew/jods/commit/fdd524cbee64abce4e2699d2af80e8cc27c4adae) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html/hydrate`: HTML from a server keeps the space next to a value. `<p>${first} ${last}</p>` showed "AdaLovelace" after the first render, and `<b>${name}</b> ${age}` lost its space too. What someone typed before the script arrived now also stays when the server writes a text on a line of its own, when it filled a `<textarea>` or another component in the same template, and more often when a value is not the one that the server had. An element of your own among the values is no longer taken for one of the template.

## 6.2.1

### Patch Changes

- [#665](https://github.com/clamstew/jods/pull/665) [`f14e6bb`](https://github.com/clamstew/jods/commit/f14e6bb02882ca3bed178519c5614ce260ac9ace) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist/local` and `jods/sync`: a list no longer loses an item after `board.current = board.tasks[0]`. When another tab, or somebody else, chose another task, that task was written into the first one, because it is the same object. The next save then removed the first task for everybody. Now `current` becomes the task that was chosen there, and the list stays right. Each task keeps its methods, getters and computed values, also when the other side sorts the list or deletes the chosen task.
  
  `jods/sync` leaves out methods, as JSON does. A method of a new item arrived on the other side as an empty object.

- [#674](https://github.com/clamstew/jods/pull/674) [`4cca0e3`](https://github.com/clamstew/jods/commit/4cca0e3354fb878eda26c41b3b52dcca52f6d891) Thanks [@clamstew](https://github.com/clamstew)! - The development warning for own class fields on `JodsElement` now says that in-place changes to an array or object are not reactive, and that the warning only detects assignments to the field itself. It skips same-value writes and non-writable fields, tells two classes with the same name apart, and still warns when a later write follows a re-render before the first check. Published production builds are unchanged.

- [#667](https://github.com/clamstew/jods/pull/667) [`4301b3e`](https://github.com/clamstew/jods/commit/4301b3e1bec3644d4df1e091e7ca0e4006c1b310) Thanks [@clamstew](https://github.com/clamstew)! - In development, `jods/element` warns once per class and field when a `JodsElement` writes an own plain field that `render()` read and nothing re-renders. Keep UI state in `state = store({ field: ... })`. For bookkeeping that should not re-render, use `_field` or `#field`. Published production builds are unchanged.

- [#682](https://github.com/clamstew/jods/pull/682) [`a7c7c0c`](https://github.com/clamstew/jods/commit/a7c7c0c8981b9e412f0a88f5ccfa175dd3ab6b4b) Thanks [@clamstew](https://github.com/clamstew)! - A read of only a user-defined Symbol key no longer follows the whole store, and adding or deleting a Symbol key no longer wakes `Object.keys()`, `in`, or a spread. A later `onUpdate()` run that reads only a user Symbol tracks nothing, the same way `computed()` does. `String(state)` and well-known Symbol reads, including `Symbol.toPrimitive`, `Symbol.toStringTag`, and `Symbol.iterator`, still follow the whole store. `getState()`, `JSON.stringify()`, and a React `useJods` selector can still react to a Symbol write. The size caps for `{ store }`, the full main entry, `{ store }` with history, `jods/react`, and `jods/preact` are raised to fit this change.

## 6.2.0

### Minor Changes

- [#662](https://github.com/clamstew/jods/pull/662) [`53bb062`](https://github.com/clamstew/jods/commit/53bb062bb3c430e31377e86df31a6de9e0649ece) Thanks [@clamstew](https://github.com/clamstew)! - Saved data that the app cannot use is kept every time, not only the first time. The first backup stays in `<key>.backup`, the latest one goes to `<key>.backup2`. Before, a second time made no backup, and the next save replaced what was there: for example when a new version of the app rejects the old data with `validate`, months after an earlier backup. This is so in `jods/persist`, `jods/persist/local` and `jods/persist/indexeddb`. `clearPersisted()` removes both.
  
  `jods/persist`: a store that the app changed after `stop()`, such as a reset after a logout, no longer writes over stored data that cannot be read at the moment. Its changes are saved when the storage can be read again, with a backup of what was there.

- [#654](https://github.com/clamstew/jods/pull/654) [`ba34e9a`](https://github.com/clamstew/jods/commit/ba34e9a5ea86c418708280c1c163f75e4fd46067) Thanks [@clamstew](https://github.com/clamstew)! - `useJods` from `jods/react` and `jods/preact` re-renders only when a value the component read has changed, using the same nested-read rule as core: reading `store.user.name` hears a replaced `user` and a changed `name`, and ignores an in-place write to a sibling key. Array `has` and key-set checks follow core's key generation, so a parent `items.map()` stays linear in the number of rows.

### Patch Changes

- [#664](https://github.com/clamstew/jods/pull/664) [`a4cb13c`](https://github.com/clamstew/jods/commit/a4cb13c778f61cc09943df4fa3b665dd4f8fc03b) Thanks [@clamstew](https://github.com/clamstew)! - `useJods()` from `jods/react` and `jods/preact` types the value it returns with `getState()`, so `state.getState()` type-checks. Remix and React Router use the same `jods/react` hook.
  
  `keyof typeof state` now includes `getState` and `subscribe`. Assigning the result, or a spread of it, to `Record<string, unknown>` or a JSON type can fail. Workaround: `const plain: T = useJods(s)`. Then `plain` and `{ ...plain }` assign as before. Use `keyof T` instead of `keyof typeof state`.

## 6.1.0

### Minor Changes

- [#644](https://github.com/clamstew/jods/pull/644) [`108a444`](https://github.com/clamstew/jods/commit/108a4444e2418f9993f4482bc116a78ae714fb15) Thanks [@clamstew](https://github.com/clamstew)! - `ancestor()` now throws when no ancestor matches. For a class target the message is like `<x-tab> must be inside <x-tabs>`. For a selector it is like `<x-foo> has no ancestor matching "div.wrap"`. Pass `{ optional: true }` to get `null`, as before.

- [#607](https://github.com/clamstew/jods/pull/607) [`3e674ba`](https://github.com/clamstew/jods/commit/3e674ba011a79f78784f580101c254ef99b9f7a9) Thanks [@clamstew](https://github.com/clamstew)! - `subscribe()` and `onUpdate()` return a function with `Symbol.dispose`, so `using stop = store.subscribe(...)` unsubscribes at the end of the block.
  
  `useJods` from `jods/react` re-renders only when a value the component read has changed.

- [#609](https://github.com/clamstew/jods/pull/609) [`aa2be84`](https://github.com/clamstew/jods/commit/aa2be84c6da06b4aa706d7c4007008ac38c2fda2) Thanks [@clamstew](https://github.com/clamstew)! - `jods/react` now requires React `>=18.0.0` (dropping React 16.8 and 17). `useJods` uses `useSyncExternalStore` from `"react"` with SSR `getServerSnapshot`, and accepts an optional `selector` / `isEqual` so components can skip re-renders on unrelated store updates, including after in-place nested mutations.

### Patch Changes

- [#650](https://github.com/clamstew/jods/pull/650) [`7ffe918`](https://github.com/clamstew/jods/commit/7ffe91858fac7b7f66c0104e35ac1a859b8172f1) Thanks [@clamstew](https://github.com/clamstew)! - `history()` redo and `travelTo()` drop a computed value or method only when that step deleted it. A function added after undo stays. `travelTo()` lands on the requested index across a deleted computed.

## 6.0.0

### Major Changes

- [#598](https://github.com/clamstew/jods/pull/598) [`042e488`](https://github.com/clamstew/jods/commit/042e488962f1321c8c81b27c4c1f4fb806794c07) Thanks [@clamstew](https://github.com/clamstew)! - `onUpdate()` and `subscribe()` now follow only what they read, the same rule as `computed()` and `JodsElement`. A callback that reads nothing still hears of every change. Until 5.x, a subscriber that took a list or an object heard of every write below that root key, even if it never read those nested values. Code that takes `s.rows` and reads a row later, in a timer or after `await`, must read the values it needs during the callback. `json(s)`, `JSON.stringify(s.rows)`, and `s.getState()` still hear of every change in what they copy.

- [#639](https://github.com/clamstew/jods/pull/639) [`ba101d0`](https://github.com/clamstew/jods/commit/ba101d0598fb2e99244172a86d5240e099902ad9) Thanks [@clamstew](https://github.com/clamstew)! - `history()` now records what each turn of your code wrote, not a full snapshot of the store. One turn is one undo step. Text typed into one field stays one step until a pause or another write. Deleting letters or pasting begins a new step, much like Ctrl+Z in a plain field, so `undo()` can bring back what was there.
  
  `entries`, `getEntries()`, `getCurrentIndex()`, and `debug` are gone. Use `canUndo`, `canRedo`, `currentIndex`, `length`, `undo()`, `redo()`, `travelTo()`, `flush()`, `clear()`, and `destroy()`. `length` is the number of steps: `${h.currentIndex} / ${h.length}` shows "3 / 7", and `travelTo(h.length)` goes to the last one.
  
  `undo()` puts back the same `Date`, `Map` or instance of a class that was there. What changes inside of one without a write to the store, such as `date.setDate(1)`, is no step.
  
  A class that extends `History` can no longer replace `undo()` or `redo()`, and TypeScript says so. Assign `h.undo = ...` instead.

- [#608](https://github.com/clamstew/jods/pull/608) [`f71d4cc`](https://github.com/clamstew/jods/commit/f71d4ccda3769d28d750c30d79810827afe00877) Thanks [@clamstew](https://github.com/clamstew)! - `history()` entries no longer include `diff`. Each entry is `{ state, timestamp }`. When you need what changed between two steps, call `diff(prev.state, entry.state)` from `jods/diff`.
  
  `diff` and `DiffResult` are no longer exported from the root `jods` entry (or from `jods/react` / `jods/preact`). Import them from `jods/diff`.

- [#610](https://github.com/clamstew/jods/pull/610) [`48bfb0a`](https://github.com/clamstew/jods/commit/48bfb0a41de4b48d9fc1e162f5a50b9138e2c17a) Thanks [@clamstew](https://github.com/clamstew)! - Filters for private data are an import. `denyList`, `allowList`, `sensitiveKeys` and `persistenceFilter` of `jods/persist`, and `sensitiveKeys`, `allowKeys` and `allowPaths` of `jods/sync`, now throw. The error names `jods/persist/filter` or `jods/sync/protect`. A store marked with `NEVER_PERSIST` throws the same way until you pass `filter`.
  
  ```js
  import { persist } from "jods/persist";
  import { filter } from "jods/persist/filter";
  import { sync } from "jods/sync";
  import { protect } from "jods/sync/protect";
  
  persist(localStorage, user, { filter: filter({ denyList: ["password"] }) });
  sync(socket, user, { protect: protect({ sensitiveKeys: ["token"] }) });
  ```
  
  The check for `__proto__`, `constructor` and `prototype` stays in `jods/persist` and `jods/sync`.

- [#623](https://github.com/clamstew/jods/pull/623) [`92ef9e1`](https://github.com/clamstew/jods/commit/92ef9e1741235de50cd2164e887f614eb5669124) Thanks [@clamstew](https://github.com/clamstew)! - Remove `jods/context`. Share state with an imported store, a prop, or `ancestor()`. `ancestor()` now walks assigned `<slot>` nodes, so a light-DOM child can find a parent inside a shadow tree around the slot.

- [#562](https://github.com/clamstew/jods/pull/562) [`7be1bf2`](https://github.com/clamstew/jods/commit/7be1bf21aabc684e766f3ee27a0c8ecb3cdef3fd) Thanks [@clamstew](https://github.com/clamstew)! - `jods/sync`: a change inside an item that was deleted meanwhile is dropped, so it no longer brings back half of the item.
  
  Before (5.x), delete vs edit could leave a ghost partial item:
  
  ```js
  // A deletes cards.c while B edits cards.c.title
  json(store) // { cards: { c: { title: "b" } } }
  ```
  
  After (6.0), the delete wins:
  
  ```js
  json(store) // { cards: {} }
  ```
  
  **A client that starts without an object no longer gets a partial one from later changes.** Send it the full state first as plain `changes`, or `patch(store, state)` before `sync()`. Half items stay possible until every peer has this version.

### Patch Changes

- [#617](https://github.com/clamstew/jods/pull/617) [`424de7c`](https://github.com/clamstew/jods/commit/424de7c7f352a2ba7d8f533c526251f74e1ed916) Thanks [@clamstew](https://github.com/clamstew)! - USAGE.md lists `jods/html/hydrate`, `jods/persist/filter` and `jods/sync/protect`.

- [#629](https://github.com/clamstew/jods/pull/629) [`34d94f5`](https://github.com/clamstew/jods/commit/34d94f558858dbaf9a34a1787aa059587af1d1c3) Thanks [@clamstew](https://github.com/clamstew)! - A subscriber or component that reads nothing for a while (`if (applying) return;`) hears of changes in rows that came into an empty list meanwhile.

- [#626](https://github.com/clamstew/jods/pull/626) [`91eb59d`](https://github.com/clamstew/jods/commit/91eb59da3d927f116d911091ddbdf4e97abb95da) Thanks [@clamstew](https://github.com/clamstew)! - The props of `JodsElement` take less code: about 95 B less for a page. An attribute in the spelling of the prop, such as `maxItems="5"`, is followed now. Before, it was only read when the element came into the page.

- [#628](https://github.com/clamstew/jods/pull/628) [`59452d0`](https://github.com/clamstew/jods/commit/59452d003820ba3d582a83e2ba63b8ac02288e42) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html` is about 600 bytes smaller, and lists with 10,000 rows are drawn faster. The browser reads the HTML of a template now, so an entity next to a value is right too: `title="Tom &amp; ${name}"`. When code of a component fails while a list is drawn, the other rows stay.

- [#635](https://github.com/clamstew/jods/pull/635) [`d111a62`](https://github.com/clamstew/jods/commit/d111a629c8be639223178b8fbfa7d9e548de3f0d) Thanks [@clamstew](https://github.com/clamstew)! - `jods/sync`: messages have no size limit any more, unless you set `maxMessageSize`. Before, a message over 1 MB was dropped (jods counts 2 bytes for each character), and only `onError` heard of it. Removing the first of 5,000 rows was enough, and the next change then reached the wrong row on the other side. If you set `maxMessageSize`, for example to `100 * 1024` as an older page of the docs did, or if your server has a limit of its own, a large change is still lost. [What sync guarantees](https://jods.run/sync/api-reference#guarantees) says what to do.

## 5.2.1

### Patch Changes

- [#615](https://github.com/clamstew/jods/pull/615) [`8b889a0`](https://github.com/clamstew/jods/commit/8b889a00f83e0e730274d0d07fd2028e3eafe147) Thanks [@clamstew](https://github.com/clamstew)! - List jods/html/hydrate with the other entries on the coding-agent page.

- [#614](https://github.com/clamstew/jods/pull/614) [`44ac097`](https://github.com/clamstew/jods/commit/44ac0978e8e29a3c047df38f8001a1aefdd10575) Thanks [@clamstew](https://github.com/clamstew)! - A component no longer redraws when a value changes that only its child read in `build()`, `onconnect()`, or `ondisconnect()`. A subclass `constructor()` body after `super()` is a JavaScript Custom Elements boundary: those reads can still be noted for the parent, so setup reads belong in `build()` or `onconnect()`.

## 5.2.0

### Minor Changes

- [#593](https://github.com/clamstew/jods/pull/593) [`8f90fb3`](https://github.com/clamstew/jods/commit/8f90fb3c5b543472f0595e7e6977a499ee2ffc0c) Thanks [@clamstew](https://github.com/clamstew)! - New optional entry `jods/diff`: the same `diff()` and `DiffResult` as `jods`. `diff` stays on the main entry until 6.0, so existing imports keep working.

### Patch Changes

- [#596](https://github.com/clamstew/jods/pull/596) [`a58f194`](https://github.com/clamstew/jods/commit/a58f1946f8d009d75cc733cc51aa61cca0d6f655) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html/hydrate` walks server HTML, strips SSR markers, and then updates with the same single-text-node runtime as `jods/html`. The page stays free of comment markers, and an app that imports both entries pays mainly for the thin walker.

- [#599](https://github.com/clamstew/jods/pull/599) [`070cfcb`](https://github.com/clamstew/jods/commit/070cfcb85150edd46b9471e4dfe0d8d31e764060) Thanks [@clamstew](https://github.com/clamstew)! - In development, `onUpdate()` / `subscribe()` warn once when a callback relies on 5.x broad wakes (Slot / MOVED / shallow object reads) that go away in jods 6.0. The warning is only enabled by the development entry.

- [#595](https://github.com/clamstew/jods/pull/595) [`0baad6b`](https://github.com/clamstew/jods/commit/0baad6b81118f4fb768c8479eea8ea0f2d363e84) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist/local` with `jods/sync` on the same store no longer loses the last write or loops across tabs. While `sync()` is active, `persist/local` still saves to `localStorage` but does not take values from other tabs, either on storage events or when saving, so each change has one path. Calling the same sync cleanup function more than once has no further effect. Stopping sync re-enables cross-tab storage takes. `persist/local` alone is unchanged.

## 5.1.0

### Minor Changes

- [#586](https://github.com/clamstew/jods/pull/586) [`f16772d`](https://github.com/clamstew/jods/commit/f16772d1bd8f31f70d8e99a87f851910656b7068) Thanks [@clamstew](https://github.com/clamstew)! - `jods/element` exports `ancestor(el, match)`. It finds the nearest ancestor by constructor or CSS selector, and it walks through Shadow DOM (`parentNode` or `host`). `closest()` stops at a shadow root.

- [#585](https://github.com/clamstew/jods/pull/585) [`aeffb62`](https://github.com/clamstew/jods/commit/aeffb626137f1fd99663294cacd5d02bcf6bc1ec) Thanks [@clamstew](https://github.com/clamstew)! - New optional entry `jods/context`: `provide` and `consume` share a value down a tree with the W3C `context-request` event, including across Shadow DOM. Unused apps pay nothing on `jods` or `jods/element`.

### Patch Changes

- [#582](https://github.com/clamstew/jods/pull/582) [`dfa0c51`](https://github.com/clamstew/jods/commit/dfa0c519927e32d525bfb1e2fbce4c6739a3100e) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html` is as fast and small as in 5.0.3 again. In 5.0.4 it drew 1,000 rows about 25% slower, needed about 60% more memory for them, and left comments in the page.

- [#589](https://github.com/clamstew/jods/pull/589) [`9936b29`](https://github.com/clamstew/jods/commit/9936b29238d563f83de02adca296c24c46225264) Thanks [@clamstew](https://github.com/clamstew)! - Bugs of 5.0 with subscribers that come and go:
  
  - A subscriber could stop hearing of changes inside of what it reads, without an error: when a computed value that reads the whole store lost its last reader for the second time
  - A store inside a store kept a record for each subscriber of the outer store that came and went. After 5,000 of them, one write to the inner store took about 500 microseconds instead of 1
  - With a store inside a store, a computed value of `json(outer)` could stay old after its last reader went
  - A subscriber that read a computed value of `json(inner)` and then wrote to that store could get a TypeError

## 5.0.4

### Patch Changes

- [#572](https://github.com/clamstew/jods/pull/572) [`98688b7`](https://github.com/clamstew/jods/commit/98688b7b727d701099081613f52a97d8b1f5750b) Thanks [@clamstew](https://github.com/clamstew)! - Many writes before the next drawing are fast again. When a component shows many rows and each of them changes, 5.0 went through everything that the component had read, for every write. With 4,000 rows that took about 65 ms, now it takes about 6 ms.

- [#563](https://github.com/clamstew/jods/pull/563) [`ee45c0e`](https://github.com/clamstew/jods/commit/ee45c0eacf370d9c1faa44d715d6a687aa1040d9) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html` and `jods/html/hydrate` share one template/DOM runtime chunk. Apps that import both pay for the core once (about 2.2 kB gzip less than before). Standalone sizes stay within budget. Public `html` / `render` APIs are unchanged.

## 5.0.3

### Patch Changes

- [#565](https://github.com/clamstew/jods/pull/565) [`62df8b3`](https://github.com/clamstew/jods/commit/62df8b38869ae414ff6dfed8fc28c21f8d9dd967) Thanks [@clamstew](https://github.com/clamstew)! - `jods/history` is smaller: about 0.3 kB less in an app that uses it with a store. When a subscriber reads `canUndo` and writes to the store too, that now belongs to the same undo step.

- [#570](https://github.com/clamstew/jods/pull/570) [`3133c25`](https://github.com/clamstew/jods/commit/3133c25bc2dbd367e5284db70f4ce629a886bdbe) Thanks [@clamstew](https://github.com/clamstew)! - Fixes for lists and templates:
  
  - When a list changes its order, the row that has the focus stays where it is in the page, and the others move around it. In Chrome the page no longer jumps to that row when the reader has scrolled away from it.
  - As few rows as possible move. When two rows next to each other left their place, nearly all others could move too.
  - An empty nested template (`` html`` ``) works again. Since 5.0.0 the next change of that place threw "n.remove is not a function".
  - The page no longer stands still when a component at the start or the end of a row takes itself away, for example a dialog that moves to the `<body>`. Such a dialog now always goes when its row does.
  - Rows with spaces around them come out in the right order more often after other code, such as a drag library, has moved one.

## 5.0.2

### Patch Changes

- [#559](https://github.com/clamstew/jods/pull/559) [`90da6a2`](https://github.com/clamstew/jods/commit/90da6a2907028cb4c4cbf1b347818986dd15ce62) Thanks [@clamstew](https://github.com/clamstew)! - If `batch(store, fn)` throws, a `beginBatch()` of another store that `fn` opened is ended too. Later writes to that store notify again.

- [#558](https://github.com/clamstew/jods/pull/558) [`1690525`](https://github.com/clamstew/jods/commit/16905255c9d20a65f94daf23226e65a14434c029) Thanks [@clamstew](https://github.com/clamstew)! - - `jods/persist/local` does not freeze a store with many keys any more. When another tab, or the last visit, had changed 10,000 values, the page did not answer for up to a minute. Now it takes less than 0.1 s. This was slow in 4.x too
  - `json()` reads a proxy of your own that is inside a store through that proxy again. 5.0.1 went around it. It still does for a proxy around a store or a part of one, so do not hide fields that way
  - A `set` without a `get` also gets `undefined`
  - `json(NaN)` and `diff(NaN, 1)` do not throw. `diff()` understands keys such as `toString`, and `NaN` is no change any more
  
  In development, `onUpdate()` says when it got something that is not a store.

## 5.0.1

### Patch Changes

- [#552](https://github.com/clamstew/jods/pull/552) [`d6d2e5b`](https://github.com/clamstew/jods/commit/d6d2e5bd8557a37c0d47888e6a96cf971efbaa11) Thanks [@clamstew](https://github.com/clamstew)! - `json()` after a change is 1.5 to 5 times as fast as in 5.0.0. For a store with many plain values it is as fast as in 4.10. And `json({ cart: cart.getState() })` works when `cart` has a getter.

## 5.0.0

### Major Changes

- [#530](https://github.com/clamstew/jods/pull/530) [`4978e8d`](https://github.com/clamstew/jods/commit/4978e8dec64ccdb211425d95e8d546b1e42a273e) Thanks [@clamstew](https://github.com/clamstew)! - A new core: a row on a page takes less than a third of the memory, and `store`, `jods/element` and `jods/html` together are about 10% smaller.
  
  What to change ([Upgrading](https://jods.run/upgrading)):
  
  - The function given to `onUpdate()` and `subscribe()` gets no arguments. Read from the store, also where the state was only passed on: `JSON.stringify(state)` would be `undefined` now, without an error. To compare, keep the last `json()`
  - `store.setState({ ... })` is gone. Write the keys, or `batch(store, () => Object.assign(store, { ... }))`. Leave out `computed()` keys: writing one throws
  - `back()`, `forward()`, `canBack` and `canForward` of `jods/history` are gone: `undo()`, `redo()`, `canUndo` and `canRedo`
  - `jods/remix` and `jods/react-router` are gone. Use a plain `store()` next to your loaders and actions: [React Router and Remix](https://jods.run/guides/remix-react-router)
  - The same function subscribed twice runs twice
  - `key=${...}` on an element inside other markup makes that element again when the key changes
  - `json(store)` and `store.getState()` in `render()` follow the store
  - What listens to a store, such as `history` and `jods/persist/local`, also hears of changes in a store inside it
  
  New: a getter in a store (`get total() { ... }`) stays up to date, one object in two places of a store stays one object, and `value=${...}` works on a `<textarea>` and a `<select>`.

## 4.10.0

### Minor Changes

- [#537](https://github.com/clamstew/jods/pull/537) [`b40eb04`](https://github.com/clamstew/jods/commit/b40eb04a53f30f3c6f89e82d0e233a0592070706) Thanks [@clamstew](https://github.com/clamstew)! - `static hydrate = true` can adopt matching server HTML on connect when the component imports `html` from `jods/html/hydrate`. `@event` handlers attach immediately, and later updates patch those nodes in place so focus stays. A structure mismatch falls back to a fresh render. Apps that keep `jods/html` pay no extra bytes.

### Patch Changes

- [#533](https://github.com/clamstew/jods/pull/533) [`16000c9`](https://github.com/clamstew/jods/commit/16000c91c6b23186b887bf85df8403a28fb907cc) Thanks [@clamstew](https://github.com/clamstew)! - `aria-expanded=${false}` now writes `aria-expanded="false"`, and `aria-pressed=${true}` writes `aria-pressed="true"`. `jods/html` and `jods/h` used the HTML boolean rule, so `false` removed the attribute and `true` set an empty text. Screen readers then missed the state. `null` and `undefined` still remove an `aria-` attribute. Other attributes keep the HTML rule: `false` removes them, and `true` sets `""`.

- [#543](https://github.com/clamstew/jods/pull/543) [`8b7acad`](https://github.com/clamstew/jods/commit/8b7acad0c72a5f45a142616f00637713557996ea) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist/indexeddb` copies a waiting change to `sessionStorage` when the page hides, and the next page of the same tab takes that copy if IndexedDB did not finish the write. The copy is dropped when something else was saved since. To know that, it saves a number next to the data, at `[key]` in the same object store.

- [#544](https://github.com/clamstew/jods/pull/544) [`98fbade`](https://github.com/clamstew/jods/commit/98fbade07bf3489c94f3b4db27ee376056cadd73) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist/indexeddb` keeps what is typed right after the Back button. Until now, a value that the other page had changed too could replace it while IndexedDB was still answering.

- [#531](https://github.com/clamstew/jods/pull/531) [`c4868dd`](https://github.com/clamstew/jods/commit/c4868dd03fcbf6883dd9c20aaec8cdda28ca9ce6) Thanks [@clamstew](https://github.com/clamstew)! - `patch()` ignores a list or other value that is not a plain object, so `patch(store, ["x", "y"])` no longer writes the keys `0` and `1`. `null` and `undefined` were already ignored.
  
  `maxMessageSize` in `jods/sync` is documented as the largest outgoing message, which is what the code checks.
  
  `createCookieStorage` keeps each persist key separately in the cookie. A cookie saved before this change is still read for any key.
  
  Nested writes through `useJods().stores` no longer print `Setting nested property`.

- [#535](https://github.com/clamstew/jods/pull/535) [`1d1ea49`](https://github.com/clamstew/jods/commit/1d1ea497e2913adf9bba6267fc990a6e349ff751) Thanks [@clamstew](https://github.com/clamstew)! - Default `jods/persist` save and load skip keys that start with `Symbol(`, including `"Symbol(jods.neverPersist)"`. `isPersistStorage` is false for a class or function that has static `getItem` and `setItem`.

- [#540](https://github.com/clamstew/jods/pull/540) [`e670c75`](https://github.com/clamstew/jods/commit/e670c75a5b4a73d79a99f14c6178deed009189e5) Thanks [@clamstew](https://github.com/clamstew)! - `sync()` no longer calls `socket.reconnect()` after a connecting or retrying socket has already opened. A pending reconnect wait is cleared on `"open"`, and `reconnect()` still runs for a closed socket, including a custom socket that reports no `readyState`.

- [#532](https://github.com/clamstew/jods/pull/532) [`d909001`](https://github.com/clamstew/jods/commit/d90900141130c9b811664fdbc29be146469f05dc) Thanks [@clamstew](https://github.com/clamstew)! - React `usePersist` now returns `isLoading: true` on the server and on the first browser render, matching Preact. The previous SSR override returned `isLoading: false` on the server only, so `if (isLoading) return <p>Loading...</p>` caused a React hydration mismatch. Apps that want SSR content instead of the loading line can omit `if (isLoading)`.

## 4.9.1

### Patch Changes

- [#528](https://github.com/clamstew/jods/pull/528) [`a4da600`](https://github.com/clamstew/jods/commit/a4da60033e7fc3cf61e5ec702b7b766d8ddb116e) Thanks [@clamstew](https://github.com/clamstew)! - `batch()` is faster: with 3 writes, 0.8 instead of 3.2 µs on a store without subscribers, 1.2 instead of 3.9 with one, 28 instead of 39 with 100. Each write after the first `batch()` is faster too.

- [#522](https://github.com/clamstew/jods/pull/522) [`439bd05`](https://github.com/clamstew/jods/commit/439bd05aeddf4acf212db3e7de02a9e7c4a8e3a5) Thanks [@clamstew](https://github.com/clamstew)! - After the Back button, a page takes what the next page saved. The browser can show a page again from memory, with its old values, and its next change then removed what the next page had saved. `jods/persist/session`, `jods/persist/indexeddb` and the full `jods/persist` now look at the storage again when the page comes back, and take what changed there. `jods/persist/local` already did.
  
  Two cases are not solved:
  
  - If someone goes back within about 100 ms after a change, the page can look before the next page has saved. Then it shows the old value, and its next change saves that. With a slow async storage, this can happen later too. `jods/persist/local` does not have this.
  - If this page has a change that is not saved yet, for example made while it went away: `session` saves it together with its other old values, so what the next page saved is gone. `indexeddb` keeps the next page's value when both changed the same top-level key.
  
  Also:
  
  - `jods/persist/indexeddb` opens its database again after someone cleared the site data while the page was open. Before, each later save failed.
  - An empty text in the storage is no longer reported as an error by `session` and `indexeddb`.
  - `session` and `indexeddb` now listen to the page as long as they save. So a store that you never stop stays in memory, about 8 kB for a small one. Call the function that `persist()` returns when you are done with a store.

- [#520](https://github.com/clamstew/jods/pull/520) [`7ba0b24`](https://github.com/clamstew/jods/commit/7ba0b24852d0b709da6f223d9f4fa148760ff213) Thanks [@clamstew](https://github.com/clamstew)! - Type errors that say what to do. A method `remove(id)` in a `JodsElement` now gets the reason in the error: HTMLElement has a method `remove()`, use another name. Hover and errors show a store as `JodsStore<{ list: Note[] }>` instead of `{} & {} & { list: Note[] } & Store<...>`. In development, reading `view.rows` from `const view = computed(() => ({ rows }))` says in the console that it needs a call: `view().rows`. The published JavaScript is the same. Code that compiled before still compiles, except for two rare things: a type test that `remove` is exactly the type of `HTMLElement["remove"]`, and an interface that extends an element and another type with its own `remove()`.

- [#526](https://github.com/clamstew/jods/pull/526) [`d80f843`](https://github.com/clamstew/jods/commit/d80f843e07caaafe781e64b300fe6b353135b360) Thanks [@clamstew](https://github.com/clamstew)! - The editor text of `json()` and `getState()` says that an element follows them in `render()` only with `stores = [store]`. No code changes.

## 4.9.0

### Minor Changes

- [#514](https://github.com/clamstew/jods/pull/514) [`7d69ddd`](https://github.com/clamstew/jods/commit/7d69dddc21e986d244d460935f68f7497f047b68) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist/session` and `jods/persist/indexeddb` say when a save fails, for example because the storage is full. Before, they said nothing, and the changes were gone after a reload.
  
  - Both have `onError`: `persist(filters, "filters", { onError: () => (page.warning = "Not saved") })`. It runs at each save that fails, and when saved data cannot be loaded.
  - Without `onError`, the first save that fails goes to the console, and so does data that cannot be loaded.

- [#510](https://github.com/clamstew/jods/pull/510) [`a2c95b8`](https://github.com/clamstew/jods/commit/a2c95b88064b0d6132615c6805903c8c635e4e7f) Thanks [@clamstew](https://github.com/clamstew)! - In development, `persist(storage, [a, b], { key })` from `jods/persist` says when two of its stores have the same key with different values. Only the value of the last store is saved, and after a reload the first store gets it. The hint names the key and two ways out: another name for it in one store, or a `persist()` with its own `key` for each store. Production builds, and what is saved, are the same as before.

- [#501](https://github.com/clamstew/jods/pull/501) [`6d3be0f`](https://github.com/clamstew/jods/commit/6d3be0fb1dcf398552ef8f691ec6e369c7fd2200) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist/local`: two tabs can now change the same list or object at the same time. Someone types in one item, and another tab adds, changes or removes another item: both changes stay. Before, the last save won for the whole top-level key, so the letters or the new item were lost.
  
  If both tabs change the same place, the last save still wins for that top-level key. Items are compared by their place in the list, so this is also so when one tab adds, removes or moves an item in front of the one that the other changes, and when both tabs make an item with the same new `id`. When jods saves has not changed.

### Patch Changes

- [#504](https://github.com/clamstew/jods/pull/504) [`d66c2a1`](https://github.com/clamstew/jods/commit/d66c2a126bc25ace08764ba7f5b3e1727af63473) Thanks [@clamstew](https://github.com/clamstew)! - Each entry has one type file next to its JavaScript, `dist/element.d.ts` for `jods/element`, with what a reader needs and nothing else: 41 type files in the package instead of 263. `exports` in package.json is less than half as long and finds the same files. The comments that an editor shows say what goes wrong most often. The types and the JavaScript are the same. With `moduleResolution: node10`, a type import from a file inside `dist`, such as `jods/dist/element/index`, no longer works. `exports` never allowed it.

## 4.8.0

### Minor Changes

- [#489](https://github.com/clamstew/jods/pull/489) [`380829d`](https://github.com/clamstew/jods/commit/380829dd03488b53e7bcfc0c51998a2b6f5dea9a) Thanks [@clamstew](https://github.com/clamstew)! - When a save fails, for example because the storage is full, jods says so.
  
  - `jods/persist/local` has `onError`: `persist(todos, "todos", { onError: () => (page.warning = "Not saved") })`. It runs at each save that fails, and when `migrate` throws.
  - Without `onError`, `jods/persist/local` and the full `jods/persist` write the error to the console, once. Before, they said nothing. The full `jods/persist` does the same when loading fails.

### Patch Changes

- [#485](https://github.com/clamstew/jods/pull/485) [`d8d59ef`](https://github.com/clamstew/jods/commit/d8d59efefb6ad9de930893168f3c870c46085994) Thanks [@clamstew](https://github.com/clamstew)! - The package has a page for coding agents, `AGENTS.d.ts`: the main entries with examples and what happens at runtime. The type files point to it and say more in their comments. No code in an app changes.

- [#499](https://github.com/clamstew/jods/pull/499) [`2aa4d46`](https://github.com/clamstew/jods/commit/2aa4d460ae29089a8835518b7a3f954394055741) Thanks [@clamstew](https://github.com/clamstew)! - A subscriber that reads the whole store with `json()` or `getState()`, and also a key or another store, keeps following the whole store when a later run reads nothing. The same goes for a `(state, previous)` subscriber that calls a computed. Before, both missed changes from then on. One place where this showed: `sync()` with `throttleMs: 0` stopped sending when its socket delivers inside `send()`.

- [#495](https://github.com/clamstew/jods/pull/495) [`e7d7e0e`](https://github.com/clamstew/jods/commit/e7d7e0e47a9928eb1cd5a7dc28c9e3178f27505a) Thanks [@clamstew](https://github.com/clamstew)! - `jods/sync`: a list that becomes an object, or an object that becomes a list, now arrives as it is. Before, `{ x: 1 }` in the place of a list arrived as `[]`, and `[7, 1]` in the place of `{}` as `{ 0: 7, 1: 1 }`. The side that makes the change needs this version; the other side can be older.
  
  `diff()` now gives `{ __old, __new }` for such a value, as for every other new value. Before, it listed the keys of both.

- [#491](https://github.com/clamstew/jods/pull/491) [`6832528`](https://github.com/clamstew/jods/commit/68325283d50a92ed31731d4ee3e919f0eeeb2fbb) Thanks [@clamstew](https://github.com/clamstew)! - `sync(new BroadcastChannel("board"), board)` now sends changes too. Before, it only received them, and said nothing. `syncWithBroadcastChannel(board, "board")` works as before, and also closes the channel when you stop.

- [#494](https://github.com/clamstew/jods/pull/494) [`7019a2a`](https://github.com/clamstew/jods/commit/7019a2a614012acdf470802f84c353869c9aacf5) Thanks [@clamstew](https://github.com/clamstew)! - After an undo, a `Date` in the store is still a `Date`, and a `Map` or `Set` keeps what is in it. Before, `undo()` and `redo()` turned a date into text and a `Map` or `Set` into `{}`. The states in `entries` hold dates as text, as before.

- [#490](https://github.com/clamstew/jods/pull/490) [`323c45c`](https://github.com/clamstew/jods/commit/323c45cade2cc476f3506f89d1c68142b98f5859) Thanks [@clamstew](https://github.com/clamstew)! - Undo with `jods/persist/local`: a change from another tab is now one step in `jods/history`. Before, each top-level key was a step of its own, so one `undo()` could bring back an old `nextId` and keep the item that used it.

## 4.7.1

### Patch Changes

- [#480](https://github.com/clamstew/jods/pull/480) [`7416b88`](https://github.com/clamstew/jods/commit/7416b885cbc332e3f8f9b5bb18c95d9190803474) Thanks [@clamstew](https://github.com/clamstew)! - `json()` after a change is about as fast as in 4.6 again. In 4.7.0 it was up to 30% slower in some apps.

## 4.7.0

### Minor Changes

- [#473](https://github.com/clamstew/jods/pull/473) [`1dfd7c4`](https://github.com/clamstew/jods/commit/1dfd7c4e631104086cd35563fe0e54a6b1c54a53) Thanks [@clamstew](https://github.com/clamstew)! - Undo: what someone types into a field is now one step in `jods/history`, without an option. So `` @input=${e => item.name = e.target.value} `` with `history(list)` is enough for "undo the new name". The step ends after a pause of a second, or when anything else is written: another field, a button, another tab, sync. Deleting or replacing more than one letter at once begins a new step, so the text before it can come back. Clicks, checkboxes, sliders and lists to choose from stay one step each, and `throttleMs` works as before. For one step per letter, as in 4.6, call `flush()` after each write.

### Patch Changes

- [#469](https://github.com/clamstew/jods/pull/469) [`80b0be9`](https://github.com/clamstew/jods/commit/80b0be932257da9ebd593995aa10f28ba7b595b4) Thanks [@clamstew](https://github.com/clamstew)! - In development, a hint in the console when `json()` gives an old value because one object is under two keys of a store, as after `list.selected = list.rows[0]`. It names both places. Keep the id instead: `list.selectedId = row.id`. Published builds do not change.

- [#444](https://github.com/clamstew/jods/pull/444) [`acff6df`](https://github.com/clamstew/jods/commit/acff6dfc0c25666867c5edc1fb3a7cc3d652efee) Thanks [@clamstew](https://github.com/clamstew)! - A store inside a store shows changes made by its own name. With `const s = store({ box })`, an element, a `computed()` or another store's subscriber that read `s.box.a` drew again after `box.a++`, but saw the old value. `json(s)` kept the old value too, `persist()` saved it, `persist/local` left an extra key in the inner store after loading, and `json(s.box)` and `batch(s.box, ...)` threw an error. In development, the "circular reference" warning now comes only when a store ends up inside itself, not for every store in a store.
  
  `json()` of a store that holds another store reads everything at each call. Keep large lists in one store.

- [#476](https://github.com/clamstew/jods/pull/476) [`7396817`](https://github.com/clamstew/jods/commit/7396817b3f8aa850d73b57510b1ad1855d7ef5ce) Thanks [@clamstew](https://github.com/clamstew)! - Undo: a typed word stays a step of its own when the handler clears the field before it adds the word, for example as a tag. After holding Backspace until a field is empty, `undo()` brings the text back.

## 4.6.0

### Minor Changes

- [#435](https://github.com/clamstew/jods/pull/435) [`d9042eb`](https://github.com/clamstew/jods/commit/d9042eb31bf1fb1b5b5af50488db847998f1fb5f) Thanks [@clamstew](https://github.com/clamstew)! - In development, `jods`, `jods/element` and `jods/persist/local` now say in the console when a call would do nothing: an array as the store, `total.value` or `${total}` instead of `total()`, a list of templates from `render()`, a button that reloaded the page, `persist()` arguments in the wrong order, and a few more. Each hint names the right call and appears once.
  
  Published builds do not change. Vite and webpack load the hints in development by themselves; in Node, use `node -C development`.

- [#427](https://github.com/clamstew/jods/pull/427) [`0cedf10`](https://github.com/clamstew/jods/commit/0cedf10c6e012b26bc3f3badea012923623c2fb5) Thanks [@clamstew](https://github.com/clamstew)! - New in `jods/element`: `onrender()`. It runs after each render, the first one too, when the new elements are in the page. Use it for what depends on the DOM, for example to open a `<dialog>` with `showModal()` when a store value says so.
  
  If a component already has a method named `onrender`, it is now called after each render. The same goes for a callback prop with that name, `static props = { onrender: null }`. Give it another name if you do not want that.

- [#427](https://github.com/clamstew/jods/pull/427) [`0cedf10`](https://github.com/clamstew/jods/commit/0cedf10c6e012b26bc3f3badea012923623c2fb5) Thanks [@clamstew](https://github.com/clamstew)! - TypeScript: `class UserCard extends JodsElement<typeof UserCard.props>` types the props everywhere: `this.size`, `render({ size }: UserCard)` and `card.size = 64` from other code. You need no `declare` fields and no interface below the class. Only types change; `extends JodsElement` works as before.

- [#455](https://github.com/clamstew/jods/pull/455) [`d23ba85`](https://github.com/clamstew/jods/commit/d23ba85fb493bb4ba84efb833e85ebb353fdceb5) Thanks [@clamstew](https://github.com/clamstew)! - The methods of a history work without the history in front: `const { undo, redo } = counterHistory` and `@click=${counterHistory.undo}`. Before, both threw an error. Read `canUndo`, `canRedo`, `entries` and `currentIndex` from the history itself, because a copy goes stale.

- [#424](https://github.com/clamstew/jods/pull/424) [`5b3c3ed`](https://github.com/clamstew/jods/commit/5b3c3ed220c39a924a4de35da7f8a0ef11f5de41) Thanks [@clamstew](https://github.com/clamstew)! - `jods/history` has better names: `undo()`, `redo()`, `canUndo` and `canRedo` replace `back()`, `forward()`, `canBack` and `canForward`. The old names still work the same way. They are marked as deprecated and go away in 5.0.
  
  If you write your own `IHistory` in TypeScript, for example a mock in a test, add the four new names.

- [#421](https://github.com/clamstew/jods/pull/421) [`9fd177c`](https://github.com/clamstew/jods/commit/9fd177c461ca84789433e7f47ef4fb97b9f473ec) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html`: an event handler in a template needs no type in TypeScript. `@input=${(event) => (form.name = event.target.value)}` works without a cast. Types only, no change to the code.

- [#434](https://github.com/clamstew/jods/pull/434) [`23c313a`](https://github.com/clamstew/jods/commit/23c313a9cab7c7985c7324222f17cb5317dfe43d) Thanks [@clamstew](https://github.com/clamstew)! - New in the package: `USAGE.md`, one short page for coding agents that find jods in `node_modules`. It has a small app that works as it is, and the points that agents guess wrong without it. It is not part of your app.

### Patch Changes

- [#427](https://github.com/clamstew/jods/pull/427) [`0cedf10`](https://github.com/clamstew/jods/commit/0cedf10c6e012b26bc3f3badea012923623c2fb5) Thanks [@clamstew](https://github.com/clamstew)! - `jods/element` is a little smaller. Nothing works differently.

- [#432](https://github.com/clamstew/jods/pull/432) [`8400fcb`](https://github.com/clamstew/jods/commit/8400fcba2872f2bcd8d1bad37e7c4835946d5857) Thanks [@clamstew](https://github.com/clamstew)! - A `computed()` that reads a history, such as `computed(() => counterHistory.canUndo)`, is right again after each change. Before, it kept its old value when nothing was subscribed to it.

- [#429](https://github.com/clamstew/jods/pull/429) [`bb2aef1`](https://github.com/clamstew/jods/commit/bb2aef135325c1055bbb597ac60c72540a024cf4) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist/local`: when a tab with an older `version` of your app is still open and saves, it no longer deletes what a newer version saved in the meantime. That goes to `<key>.backup` first, unless there is a backup already.

- [#463](https://github.com/clamstew/jods/pull/463) [`5932dfc`](https://github.com/clamstew/jods/commit/5932dfc255028f1ede66c831648a7f188627db81) Thanks [@clamstew](https://github.com/clamstew)! - `npm install jods` now works in apps with React Router 6 or older, and in Remix 2 apps. It stopped with `ERESOLVE`, also if you only used the store. `jods/react-router` itself still needs React Router 7 or later.

- [#459](https://github.com/clamstew/jods/pull/459) [`af8e09c`](https://github.com/clamstew/jods/commit/af8e09ca03fcf8836d1e44258215ae68066fe268) Thanks [@clamstew](https://github.com/clamstew)! - `setState()` in `render()` draws the element again when it changes a value that this `render()` has already read. Before, an element with a `store` or `stores` field could keep the old value on the page. An assignment already worked. As with an assignment, this does not hold for the first `render()` after the element is added to the page.

- [#459](https://github.com/clamstew/jods/pull/459) [`af8e09c`](https://github.com/clamstew/jods/commit/af8e09ca03fcf8836d1e44258215ae68066fe268) Thanks [@clamstew](https://github.com/clamstew)! - Smaller files: an app with `store`, `jods/element` and `jods/html` loads about 0.5 kB less JavaScript (gzip).

- [#448](https://github.com/clamstew/jods/pull/448) [`68c2d58`](https://github.com/clamstew/jods/commit/68c2d58e228dff41a7397ccaddeae5844fd9cb3e) Thanks [@clamstew](https://github.com/clamstew)! - `jods/sync`: one connection or subscriber that throws no longer stops the others, and the rest of the change is still applied. A server that passes changes on with `throttleMs: 0` sends each change whole, in one message. Messages and `patch()` can no longer set the length of a list or give it a named key: to empty a list, write `list: []`. When a subscriber throws, `patch()` applies the whole change first and then throws that error.

- [#448](https://github.com/clamstew/jods/pull/448) [`68c2d58`](https://github.com/clamstew/jods/commit/68c2d58e228dff41a7397ccaddeae5844fd9cb3e) Thanks [@clamstew](https://github.com/clamstew)! - `jods/sync`: a new key set to `undefined` no longer arrives as `{}` on the other side, where `if (state.error)` was then true. It arrives as in JSON: the key is missing, and in a list the item is `null`. This also works when the other side has an older version.

## 4.5.0

### Minor Changes

- [#417](https://github.com/clamstew/jods/pull/417) [`9cc75dc`](https://github.com/clamstew/jods/commit/9cc75dceb6c4cbe490358037c3cecdd575859f8e) Thanks [@clamstew](https://github.com/clamstew)! - New option in `jods/persist/local`: `validate`. It gets the saved data and says if your app can use it, for example `validate: (data) => Array.isArray(data.items)`. When it returns false or throws, nothing is loaded. The store keeps its own values, and the next save copies the old data to `<key>.backup`, unless there is a backup already.

## 4.4.1

### Patch Changes

- [#411](https://github.com/clamstew/jods/pull/411) [`417636e`](https://github.com/clamstew/jods/commit/417636e49447c0055137042843df8925db76c863) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist/local`, `jods/persist/session` and `jods/persist/indexeddb` save a waiting change when the page is hidden, as `jods/persist` already did. A phone can end a hidden page without another event, and the last change was then lost.

## 4.4.0

### Minor Changes

- [#409](https://github.com/clamstew/jods/pull/409) [`78f7286`](https://github.com/clamstew/jods/commit/78f728651bb2a400743ac79fc9364f30437d6f98) Thanks [@clamstew](https://github.com/clamstew)! - New in `jods/element`: `static styles` for elements with `static shadow = true`. Give it CSS text, a stylesheet, or a list of them. All elements share one stylesheet for the same text, and you no longer need a `build()` for it.
  
  If a component of yours already has a `static styles` for something else, rename it: jods now reads that name.

## 4.3.1

### Patch Changes

- [#407](https://github.com/clamstew/jods/pull/407) [`39b2f59`](https://github.com/clamstew/jods/commit/39b2f593d9c18dad6f45577cca0cc653db10de41) Thanks [@clamstew](https://github.com/clamstew)! - Changing the order of a keyed list in `jods/html` moves far fewer rows in most cases. Swapping two rows far apart in a list of 1,000 moved every row between them. Now it takes 3 moves.

## 4.3.0

### Minor Changes

- [#392](https://github.com/clamstew/jods/pull/392) [`26afa7b`](https://github.com/clamstew/jods/commit/26afa7b488fa1e158c75225e7e4f23438241a34b) Thanks [@clamstew](https://github.com/clamstew)! - `@submit` in `jods/html` no longer reloads the page when it is on a form without `action` and `method`: jods calls `preventDefault()` for you, before your handler runs. So `event.defaultPrevented` is already `true` in your handler and in those of parents. Forms and buttons that say where or how to send work as before. To get the reload back, write `action=""`.

### Patch Changes

- [#400](https://github.com/clamstew/jods/pull/400) [`a16925c`](https://github.com/clamstew/jods/commit/a16925c53c16b5b475847e8622a019f570cda7a0) Thanks [@clamstew](https://github.com/clamstew)! - In `jods/html`, the caret stays behind the same letter when `.value` changes in the field someone types in (at the end, it stays at the end), and a render that starts inside another render of the same container waits for it, so lists no longer get duplicate rows. A `key` also works after a comment or text, as `NaN` and in capitals, and a DOM node you move to another hole or row is no longer lost.

## 4.2.0

### Minor Changes

- [#389](https://github.com/clamstew/jods/pull/389) [`cbaac41`](https://github.com/clamstew/jods/commit/cbaac4183c55d1875bf296dff53d837f3a4d7fa0) Thanks [@clamstew](https://github.com/clamstew)! - feat(persist): two open tabs with `jods/persist/local` keep each other's changes. Before, the last save replaced everything the other tab had saved. Now a save keeps each top-level key that only the other tab changed, and an open tab shows those changes. When both tabs change the same key, the last save wins for that key. Of two saves within about a millisecond, one can still be lost, and up to about 15 milliseconds when a tab closes or reloads with an unsaved change. Use the same `include` and `exclude` in every tab, or another key. Things that belong to one tab, such as the open item or a busy flag, now follow the other tab: put them in `exclude`. Do not let each tab insist on its own value for one key, or they answer each other forever. A tab that still runs an older release overwrites everything until it is closed. That also removes keys that only your new version has, even from an open new tab. The entry grows from 745 B to 1,080 B. `jods/persist/session`, `jods/persist/indexeddb` and full `jods/persist` work as before.

## 4.1.1

### Patch Changes

- [#378](https://github.com/clamstew/jods/pull/378) [`0f5ac87`](https://github.com/clamstew/jods/commit/0f5ac87002a462eafda57c6e3bae407b6e5d017d) Thanks [@clamstew](https://github.com/clamstew)! - In development, `JodsElement` warns when `render()` returns a list of `html` templates. Such a list showed as `[object Object]`, without a word. Return `` html`${list}` `` instead.

- [#376](https://github.com/clamstew/jods/pull/376) [`2420ce1`](https://github.com/clamstew/jods/commit/2420ce18e2aed86876057a822d1f90b9282eccfe) Thanks [@clamstew](https://github.com/clamstew)! - fix(json): `json()` gives a `Date` as an ISO string, as `JSON.stringify()` does. It gave `{}`, so `jods/persist` saved every date as `{}` and `jods/sync` sent it that way. `jods/sync` did not notice when a date changed; now it sends the change, and the date arrives as a string.

- [#376](https://github.com/clamstew/jods/pull/376) [`2420ce1`](https://github.com/clamstew/jods/commit/2420ce18e2aed86876057a822d1f90b9282eccfe) Thanks [@clamstew](https://github.com/clamstew)! - fix(persist): `persist()` from `jods/persist` throws an error that shows the right call when the arguments are in another order. `persist(store, { key })` used to save nothing, and `persist(storage, store, "key")` saved under the key `"jods"`. No storage, or one without `getItem` such as `localStorage` on a Node 25 server, does not throw.

- [#376](https://github.com/clamstew/jods/pull/376) [`2420ce1`](https://github.com/clamstew/jods/commit/2420ce18e2aed86876057a822d1f90b9282eccfe) Thanks [@clamstew](https://github.com/clamstew)! - fix(persist): a loaded list no longer gets keys from the default items. If the app starts with `[{ id: 1, pinned: true }]` and the user saved `[{ id: 2 }]`, the reload gave `[{ id: 2, pinned: true }]`. This was in `jods/persist/local`, `/session` and `/indexeddb`, and in `jods/persist` for lists with `computed()` items. Methods on the items stay.

- [#376](https://github.com/clamstew/jods/pull/376) [`2420ce1`](https://github.com/clamstew/jods/commit/2420ce18e2aed86876057a822d1f90b9282eccfe) Thanks [@clamstew](https://github.com/clamstew)! - fix(persist): `jods/persist` also saves a waiting write when the page is hidden, because a phone can end a hidden page without closing it. `jods/persist/indexeddb` now tries to save a waiting write when the page closes. The browser may still cut it off.

- [#376](https://github.com/clamstew/jods/pull/376) [`2420ce1`](https://github.com/clamstew/jods/commit/2420ce18e2aed86876057a822d1f90b9282eccfe) Thanks [@clamstew](https://github.com/clamstew)! - fix(persist): `throttleMs` in `jods/persist` saves at that interval during steady writes. It worked as `debounceMs`, so nothing was saved until the writes stopped.

- [#376](https://github.com/clamstew/jods/pull/376) [`2420ce1`](https://github.com/clamstew/jods/commit/2420ce18e2aed86876057a822d1f90b9282eccfe) Thanks [@clamstew](https://github.com/clamstew)! - fix(persist): `jods/persist` loads a `version` key of your own. It was saved but never loaded, so the next save put the default over it. With the `version` option set, `version` is still the schema version. If your store holds the app's own version as a constant, the saved, older value now replaces it on load: keep it out of the store, or put `"version"` in `denyList`, which now works for this key too.

## 4.1.0

### Minor Changes

- [#370](https://github.com/clamstew/jods/pull/370) [`983a892`](https://github.com/clamstew/jods/commit/983a892cd3ddb054f0efb185fafff0a38e82a1a1) Thanks [@clamstew](https://github.com/clamstew)! - `JodsElement` passes itself to `render()`, so you can write `render({ user, size })` instead of reading each prop from `this`.
  
  If your `render()` already has an optional parameter of its own, such as `render(force = false)`, it now gets the element. Read that value from `this` instead, or move the code to a method with another name and call it from `render()`.

## 4.0.1

### Patch Changes

- [#355](https://github.com/clamstew/jods/pull/355) [`29f13d9`](https://github.com/clamstew/jods/commit/29f13d9d35388f59d6d6477db8045baac3bc102a) Thanks [@clamstew](https://github.com/clamstew)! - The README and the package description start with Web Components. Using only the store in React or another framework comes right after.

- [#366](https://github.com/clamstew/jods/pull/366) [`76ba649`](https://github.com/clamstew/jods/commit/76ba649ff8b2ee950df12080f657839536391f7e) Thanks [@clamstew](https://github.com/clamstew)! - fix(html): in Safari, a keyed row keeps its focus and caret when the list changes order. Before, someone typing in a row could lose the focus, and on a phone the keyboard could close.

## 4.0.0

### Major Changes

- [#277](https://github.com/clamstew/jods/pull/277) [`785c0d4`](https://github.com/clamstew/jods/commit/785c0d499a3ac322fc10dd049e4c264cd43a6ca9) Thanks [@clamstew](https://github.com/clamstew)! - Add a lazy, connect-scoped `this.signal` AbortSignal getter on `JodsElement`. The signal aborts on disconnect, right after `ondisconnect()`, and a reconnect gets a fresh signal. Reading `this.signal` before connect, inside `build()`, or after disconnect returns an already-aborted signal.
  
  **Breaking:** if your element already has a `signal` of its own, rename it. `this.signal` is now read-only on `JodsElement`, so assigning to it throws, and TypeScript does not let a subclass declare a member with that name. A `static props` key named `signal` still works at runtime.
  
  `jods/element` now uses `Object.hasOwn`, as the store already does: Chrome 93, Firefox 92, Safari 15.4 or later.

- [#335](https://github.com/clamstew/jods/pull/335) [`478dfb7`](https://github.com/clamstew/jods/commit/478dfb7567b1c6e1bb6958156cbb92715f232244) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html`: a component in a template has its props before its first render. `<user-card .user=${user}>` used to render once without `user`, and then again with it.
  
  **Breaking:** when a template contains a custom element, its values are set before the template goes into the page. So `connectedCallback()` runs after the values are set, and a property that only works in the page, such as `.scrollTop`, has no effect on the first render of such a template. Templates without custom elements work as before.

- [#314](https://github.com/clamstew/jods/pull/314) [`2628527`](https://github.com/clamstew/jods/commit/26285272f45e30be7fac25b5f7632a83070ba9df) Thanks [@clamstew](https://github.com/clamstew)! - Reads that depend on which keys exist are now tracked, on the store and on nested objects: `Object.keys()`, `Object.values()`, spread, `for...in`, `in`, `Object.hasOwn()`, and reading a key that is not there yet. Before, a `computed()` or another store's subscriber that did this kept its old answer when a key was added.
  
  What changes for existing code:
  
  - `computed()` that reads `json(store)`, `store.getState()` or a missing key updates when a top-level key is added. One that read a missing key ran up to five times on every read and now caches like any other.
  - Setting a new nested key to `undefined` notifies, as it already did at the top level.
  - Deleting a nested key no longer runs readers of its sibling keys. A subscriber on another store that only holds the object (`other.a`) and reads nothing from it is not called for that delete, the same as for nested writes.
  - A subscriber whose only store read is a missing key is called when that key appears, not on every write. An element that reads a missing key in `render()` repaints when the key is added.
  - A deleted top-level key that is added again is listed last, as in a plain object.
  - A subscriber that reads an array both directly and through a `computed()` runs once per array method, not twice.
  - `history()` lists a deleted top-level key as `{ __removed: 1 }` in `entry.diff`, the form it already used for nested keys.
  
  Two things cost more, because they are now tracked: adding and deleting a nested key (about 1.3 to 2.3 µs), and a `computed()` that loops over a large array (10-30%).
  
  A subscriber on another store that looks up many different missing top-level keys keeps a small entry for each one until it unsubscribes.

- [#328](https://github.com/clamstew/jods/pull/328) [`bc6e9b9`](https://github.com/clamstew/jods/commit/bc6e9b9362fd66c4590ac0fdfde3283f8e4865e2) Thanks [@clamstew](https://github.com/clamstew)! - - `sync(store, socket)` and `syncWithBroadcastChannel("name", store)` throw and name the right order. `sync` used to sync nothing, without a word.
  - `sync()` uses `throttleMs`, as its docs said. It was ignored. `jods/stream` takes `throttleMs` too. `throttle` still works in both and is deprecated.
  - `sync(new WebSocket(url), store)` type-checks.
  - New: `history.flush()` ends the current undo step when you use `throttleMs`, for example on blur.
  - `sync()` no longer calls a `patchState()` method if the store has one. It was never documented.
  - A data channel that is still connecting, or has closed, no longer counts as open.
  - A step that `history` was still waiting to record is recorded as subscribers saw it, also when that happens inside `batch()`.
  - A socket with neither `addEventListener` nor `onmessage` throws. It used to receive nothing.

- [#315](https://github.com/clamstew/jods/pull/315) [`b4ee6d0`](https://github.com/clamstew/jods/commit/b4ee6d0aeaced0a3c957cbeb287908378990f837) Thanks [@clamstew](https://github.com/clamstew)! - When a subscriber throws, or writes to the store while it runs, the other subscribers are still told about the change, and the error is thrown once they have been. These cases are fixed:
  
  - A subscriber that threw could stop others from hearing about a write, and left `json()` on the old value.
  - An error from a subscriber that reads a `computed()` was swallowed in some cases. It is now thrown to the code that made the write, like any other subscriber error.
  - `setState({ key: computed(...) })` returned `null` and notified nobody.
  - Replacing a `computed()` did not notify other stores' subscribers, or computeds that read it. Inside `batch()` it notified nobody.
  - Inside `batch()`, what a computed's setter wrote reached nobody.
  - When a subscriber wrote during a write, `setState()`, undo or batch, others could be left on an older value. A `(state, previous)` subscriber now gets the state after that write. If it had not been told about the first change yet, it gets one call that covers both, with `previous` from before the first. On a store with a `computed()` key, `previous` can still be older than the change, after writes that nothing looked at.
  - A subscriber that reads a `computed()` over another store could miss a change made while its own store was being written.
  - A subscriber could be given the same `(state, previous)` pair twice when another store it reads changed during a write. The second call now goes from the state it was last shown to the state now.
  - A subscriber that reads the whole store (`getState()`, `json()`) and threw once was no longer called for keys it had not read directly.
  - After `commitBatch()` inside a nested `batch()` that then threw, later writes in the outer batch were never delivered.
  - `computed(() => json(store).x)` could stay stale when `history` was attached or after a batch.
  - With `history`, a batch during which a subscriber wrote was saved as two undo steps. It is now one.
  - `json()` returned `0` for `-0` next to a nested `computed()`.
  
  A write that a sealed or frozen store refuses now throws and changes nothing. Before, it could be half applied.
  
  If `batch()` ends with a `beginBatch()` still open on the same store, later writes to that store now wait for its `commitBatch()`. Before, some of them were recorded right away and others waited.
  
  Not changed: a subscriber is not called again for what *another* subscriber writes while it is itself still running, `markComputedDirty()` inside a batch does not call the computed's subscribers, `history.back()` and `forward()` do not pass on a subscriber's error, and a subscriber that threw on its first run is not told about other stores it read in that run.
  
  At the end of a batch, a store's own subscribers and those of other stores that read it can run in a different order than before.

- [#308](https://github.com/clamstew/jods/pull/308) [`94515a6`](https://github.com/clamstew/jods/commit/94515a6b8d4b4b615267fb8874b77bc482082345) Thanks [@clamstew](https://github.com/clamstew)! - Stop `jods/persist` from replacing stored data it could not load. Before, a cut-off value, a throwing `migrate` or one failed API response made it save the store's defaults over the user's data within 100 ms.
  
  - A value that fails to load stays in storage. It is copied to `<key>.backup` before the app's first save, also in `jods/persist/local`, `jods/persist/session` and `jods/persist/indexeddb`.
  - **Breaking:** nothing is written on first load any more, only after the app changes the store or when loading changed the value. This also stops a second tab from undoing the first tab's edit.
  - **Breaking:** `createAPIStorage`, `createEncryptedStorage` and `createFallbackStorage` throw when a read fails, instead of returning `null`. `persist()` passes the error to `onError`.
  - `clearPersisted()` also removes the backup.
  - When `createFallbackStorage` could not read a key from a storage, it saves that key to the next storage until a read works. If it had read the key before, `persist()` reports the failed read, and a store that has already read the key keeps saving.

- [#309](https://github.com/clamstew/jods/pull/309) [`27ada53`](https://github.com/clamstew/jods/commit/27ada53f4ca7b945765797d2fa3c5e7d63a281bd) Thanks [@clamstew](https://github.com/clamstew)! - Fix the `jods/persist` filters for nested data.
  
  - `sensitiveKeys`, `denyList` and `NEVER_PERSIST` now apply inside arrays. Before, the `password` in `users: [{ password }]` was saved.
  - `allowList: ["preferences"]` keeps the whole object. Before, it saved `preferences` as `{}`, so its contents were lost on reload.
  - `allowList: ["user.name"]` keeps only objects and lists on the way to `name`. A plain value stored in `user` is no longer saved.
  - `*` in a path stands for one level: any object key or array item. A number picks an object key, or any array item.
  - **Breaking:** `allowList` paths and `persistenceFilter` also apply inside arrays. A filter that lists the keys to keep must check `path` too, or it empties array items.
  - Filters run once per save instead of on every write, and a filter that throws is reported through `onError`.
  - `persist()` with `version` no longer adds `version` to `json(store)`.
  - A subscriber that throws while stored data is loading no longer stops the rest from loading. The error goes to `onError`.

- [#309](https://github.com/clamstew/jods/pull/309) [`27ada53`](https://github.com/clamstew/jods/commit/27ada53f4ca7b945765797d2fa3c5e7d63a281bd) Thanks [@clamstew](https://github.com/clamstew)! - Fix the order of saves in `jods/persist`.
  
  - Stopping persistence saves a waiting write at once. Before, the save ran later, so `clearPersisted()` on logout could be undone.
  - **Breaking:** with async storage, what the app writes while the stored value is loading is merged into it and saved. Before, the stored value replaced it. Lists are the exception: items added to the end with `push()` are kept, but after any other change, such as `s.todos = [...s.todos, x]`, the stored list stays. If your app shows placeholder values from a persisted store, await `persist()` first.
  - The `timeout` option of `createAPIStorage` now works. A save that never finishes stops blocking the key after 30 seconds.
  - With async storage, only one save runs at a time, so an older save can't land last unless it takes over 30 seconds. `clearPersisted()` and a new `persist()` on the same key wait for it.

- [#311](https://github.com/clamstew/jods/pull/311) [`28eb8df`](https://github.com/clamstew/jods/commit/28eb8df1cdff04f561f6e17b1ba9b8696dae5808) Thanks [@clamstew](https://github.com/clamstew)! - Fix: `jods/remix` and `jods/react-router` no longer share one user's state with another on the server.
  
  `defineStore()` and `createPersistedStore()` kept one store per module, so requests that overlapped on the same server could read each other's data. On the server (where there is no global `document`), every loader and action call now has its own state, and `useJods()`, `useJodsStore()` and `useOptimisticUpdate()` render the loader data of the current request. In the browser, only one thing changes: `useJodsStore()` no longer adds a `_reactContext` key to the store.
  
  **Breaking, on the server only:**
  
  - Using the shared store throws an error: `store.store`, `getState()`, `setState()`, `getJodsSnapshot()`, `rehydrateClient()`, and the `store` from `createPersistedStore()`. This includes code that runs when a module loads, such as `onUpdate(user.store, …)`. Use the value that the loader or action returns.
  - `action` runs the store's `loader` before the handler, so `current` is the state of the user who sent the form.
  - State set by an action does not stay in memory for later requests. Save it in the handler and read it in `loader`.
  - A page only renders store data that a loader on that page returned, from the store's `loader` or `withJods()`. Otherwise it renders `defaults`.
  - The result of a store's `loader` has an extra `"__jods:<name>"` key, which marks the data as that store's state. A route that adds other data must keep the whole result, as in `{ ...(await user.loader(args)), posts }`. `withJods()` data has no extra key.
  - `createPersistedStore().getState(request)` returns a new store for each call. Pass that store to `persistState()`.
  - Unit tests that use these stores without a DOM environment get the server behavior.

- [#323](https://github.com/clamstew/jods/pull/323) [`f2956b6`](https://github.com/clamstew/jods/commit/f2956b61a99c4f881e19512f26c964b7f37657f1) Thanks [@clamstew](https://github.com/clamstew)! - - `setState()` inside `batch()` is now part of the batch. Subscribers used to be called at once, and again when the batch ended. It returns `null` there, because nothing has been delivered yet.
  - `history` `back()`, `forward()` and `travelTo()` remove keys that the entry does not have. They used to stay in the store. All values change in one step, and then subscribers that read a removed key are told once more that it is gone.
  - `setState(null)` and `setState(undefined)` do nothing instead of throwing.

- [#327](https://github.com/clamstew/jods/pull/327) [`a6c132a`](https://github.com/clamstew/jods/commit/a6c132afd2d510a4158acbea5a915494e4f368a7) Thanks [@clamstew](https://github.com/clamstew)! - Internal helpers are no longer public. If you used one, this is what to do:
  
  | Removed | From | Use instead |
  | --- | --- | --- |
  | `isBatchActive` | `jods` | the same function from `jods/batch` |
  | `createSignal`, `getCurrentSubscriber`, `setCurrentSubscriber`, `markComputedDirty`, `markAllComputedDirty`, `COMPUTED_SYMBOL`, `COMPUTED_IS_DIRTY` | `jods` | nothing; they were internal |
  | `saveStateToStorage`, `loadDataAsync`, `loadDataSync`, `shouldPersistProperty`, `applySecurityFiltering`, `filterNestedObject`, `_INTERNAL_PERSIST_SYMBOL_DO_NOT_USE_DIRECTLY` | `jods/persist`, `jods/react-router`, `jods/remix` | `persist()` and its options |
  | `JodsCore` | `jods/react-router`, `jods/remix` | the named exports |
  | the `options` argument and `StoreContextOptions` type | `store()` | leave it out; it did nothing |
  | the `batchName` argument | `batch()`, `beginBatch()` | leave it out; it did nothing |

- [#334](https://github.com/clamstew/jods/pull/334) [`43f08b1`](https://github.com/clamstew/jods/commit/43f08b13da79ff2a3a976913872b7e066f6593f8) Thanks [@clamstew](https://github.com/clamstew)! - `jods/zod` now checks data in ES modules. `j` and `jod` are Zod's own `z`, with every method and all types (`j.infer<typeof Schema>`). Before, in Node ES modules and in bundled apps they did not find Zod, printed a warning, and accepted everything.
  
  **Breaking:**
  
  - `j` and `jod` are no longer exported from `jods/remix` and `jods/react-router`. Import them from `jods/zod`. Those two entries are about 1 kB smaller.
  - Without Zod installed, importing `jods/zod` fails instead of printing a warning.

### Minor Changes

- [#278](https://github.com/clamstew/jods/pull/278) [`46dedc4`](https://github.com/clamstew/jods/commit/46dedc462762442139e13890620ad5db17bc581b) Thanks [@clamstew](https://github.com/clamstew)! - Add optional `jods/i18n` for store-backed localization: load plain JSON message catalogs per locale, interpolate `{name}` tokens, resolve plurals with `Intl.PluralRules`, and format numbers, currency, dates, relative time, and lists through built-in `Intl` APIs. Opt-in subpath only; the main `jods` entry is unchanged.

- [#282](https://github.com/clamstew/jods/pull/282) [`173f9d0`](https://github.com/clamstew/jods/commit/173f9d079d13aa6725744fe4028acc465856314d) Thanks [@clamstew](https://github.com/clamstew)! - `batch()` and `beginBatch()` no longer deep-copy the whole store up front. The previous-state copy now happens only before the first nested write in the batch, so batching root-key writes costs the same on small and large stores.
  
  `previous` in a batch is now as cheap as after a plain write, and has the same limits:
  
  - If you keep a `previous` object, later nested writes to the store show in it. Copy it first if you need it later (`structuredClone(previous)`).
  - If something else changes an object that this store also holds, such as another store or your own code writing the raw object, `previous` shows the changed value.
  - `Object.defineProperty()` on a nested object inside a batch shows in `previous`. Assign instead.

- [#279](https://github.com/clamstew/jods/pull/279) [`3ff1b1c`](https://github.com/clamstew/jods/commit/3ff1b1c0623bff579830f58d38a92a918467bb11) Thanks [@clamstew](https://github.com/clamstew)! - Support `key=${id}` on the first element of a nested `jods/html` template so list rows keep their DOM nodes across reorder, insert, and delete without `jods/list`. The `key` is not written to the DOM. Unkeyed children still reconcile by position.

- [#332](https://github.com/clamstew/jods/pull/332) [`8bcde2a`](https://github.com/clamstew/jods/commit/8bcde2a12c27cbb57e2eb893c3c4e340f87cdbf3) Thanks [@clamstew](https://github.com/clamstew)! - `jods/persist`, `jods/persist/local` and `jods/persist/session` save a waiting write when the page closes. It used to be lost if the tab closed within `debounceMs` of the write. Asynchronous storage, such as IndexedDB, may still not finish in time.
  
  `usePersist` from `jods/preact` no longer looks for test mocks at run time or hides hook errors.
  
  A component that uses `usePersist` or `useClientPersist` with asynchronous storage stops saving when it unmounts before the stored data has loaded.

- [#312](https://github.com/clamstew/jods/pull/312) [`31b7e42`](https://github.com/clamstew/jods/commit/31b7e421fce4a0d4a1366374492784e7bc65304e) Thanks [@clamstew](https://github.com/clamstew)! - Fix writes that `jods/sync` lost.
  
  - A local write waiting for the throttle is still sent when a remote patch arrives first.
  - `batchUpdates` sends every change inside a nested object, not only the last one, and sends the latest values.
  - Writes made while the socket is closed are sent when it opens. A message that `send` rejects is tried again with the next write.
  - Removing and adding list items at the same time no longer leaves holes, in `patch()` too: an index past the end adds at the end.
  - A change that `filter` rejects is skipped. Before, it held back every later change.

- [#312](https://github.com/clamstew/jods/pull/312) [`31b7e42`](https://github.com/clamstew/jods/commit/31b7e421fce4a0d4a1366374492784e7bc65304e) Thanks [@clamstew](https://github.com/clamstew)! - Make the `jods/sync` protection options work. Before this release `sensitiveKeys`, `allowPaths` and `validateSchema` were accepted but ignored, and `onPatchReceive` could not block a patch. If you relied on them, blocked values may have been sent and unvalidated changes may have been applied.
  
  - `sensitiveKeys` and `allowPaths` now apply to outgoing and incoming changes, including values inside a parent that is replaced or removed. `*` matches any one key. A number in `sensitiveKeys` blocks every numbered key in that place, because list items move. A number in `allowPaths` allows nothing below the top level: use `*`.
  - Don't use `__old`, `__new`, `__added`, `__removed` or `__circular` as data keys. They mark changes in messages, so with path rules set, incoming changes to such keys can be dropped or misread.
  - `validateSchema` accepts a function or a schema with `parse()`. Rejected messages are reported through `onError`.
  - `onPatchReceive` blocks the patch when it returns `null`, and applies the returned message when it returns one. Returning anything else still applies the patch.
  - A throw in `mapFromPatch`, `mapToPatch`, `sanitize` or `onPatchReceive` now stops that message and calls `onError`. Before, the unprocessed changes went through.
  - Incoming changes are checked after `mapFromPatch`, so rules use local key names, and `filter` also runs on incoming changes when `allowKeys` is set.

### Patch Changes

- [#286](https://github.com/clamstew/jods/pull/286) [`92ae94c`](https://github.com/clamstew/jods/commit/92ae94c61b7d9561a24817918513215d582c0c9a) Thanks [@clamstew](https://github.com/clamstew)! - Faster store reads and writes: a write with one subscriber is about 1.5x faster, nested writes about 2x, and one write in a 1,000-row store where every row has a subscriber about 2.4x. Also fixes a subscriber that unsubscribed itself mid-run leaving a tracked key behind, and a stale nested read when two stores share one object.

- [#297](https://github.com/clamstew/jods/pull/297) [`078628f`](https://github.com/clamstew/jods/commit/078628f94bf5d46c4c898c408acb8678b65ca839) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html` creates rows about twice as fast: each template is parsed once and cloned. An event listener now stays attached when its handler changes, so it keeps its order among other listeners, and a handler swapped during dispatch receives the current event.

- [#322](https://github.com/clamstew/jods/pull/322) [`5d625e6`](https://github.com/clamstew/jods/commit/5d625e6c6631695a74520a842bacde877d6552fd) Thanks [@clamstew](https://github.com/clamstew)! - `jods/html` renders on linkedom again. Since faster row creation landed, templates came out empty there, so component tests that run on linkedom failed.

- [#298](https://github.com/clamstew/jods/pull/298) [`cab6317`](https://github.com/clamstew/jods/commit/cab631788b7041a83e91340198b263cf86b1b841) Thanks [@clamstew](https://github.com/clamstew)! - Fix `jods/html` dropping content when a nested template starts or ends with a value, such as `html\`${a} and ${b}\`` inside another template.

- [#326](https://github.com/clamstew/jods/pull/326) [`595647e`](https://github.com/clamstew/jods/commit/595647ef776da7934ff1a2e3d0832c68c65d1024) Thanks [@clamstew](https://github.com/clamstew)! - Components can be tested on `linkedom` with only `document`, `HTMLElement` and `customElements` set as globals. `jods/html` and `jods/h` used to need `Node` and `DocumentFragment` too, and the development build warned about `static props` for no reason. Nodes from another window, such as an iframe, are now treated as nodes instead of text.

- [#296](https://github.com/clamstew/jods/pull/296) [`3ee00d6`](https://github.com/clamstew/jods/commit/3ee00d6baef85b19fa9a5ad1e22eee5e59bd6140) Thanks [@clamstew](https://github.com/clamstew)! - `reconcileList` moves only the rows that changed place. Swapping two rows in a 1,000-row list moves 2 DOM nodes instead of 997.

- [#287](https://github.com/clamstew/jods/pull/287) [`f0e0d10`](https://github.com/clamstew/jods/commit/f0e0d1022eac346205339522c5b45da15cca874a) Thanks [@clamstew](https://github.com/clamstew)! - Writes no longer copy every top-level key when no subscriber takes `(state, previous)`. One write to a 10,000-key store with a subscriber drops from about 5 ms to 2 µs, and stores of ordinary size are 10-30% faster to write. Stores with `computed()` keys are unchanged.
  
  A subscriber counts as taking the state when it has parameters, or reads `arguments`. If yours ignores the state, write it as `() => …`. The React, Remix and React Router hooks now do.

- [#324](https://github.com/clamstew/jods/pull/324) [`dac2d1f`](https://github.com/clamstew/jods/commit/dac2d1f5f1511f4bf163f90266030e3eb1935606) Thanks [@clamstew](https://github.com/clamstew)! - `useJods()` from `jods/react` no longer adds `_reactContext: true` to your store. The key was saved, synced and shown in `json()`. Data that `persist` saved with an earlier version still has it: remove it once with `delete store._reactContext`.

- [#280](https://github.com/clamstew/jods/pull/280) [`8afe459`](https://github.com/clamstew/jods/commit/8afe459ddc0017de46fc9cdb7dd6b6e073464652) Thanks [@clamstew](https://github.com/clamstew)! - Fix `useJods` and the Remix and React Router hooks throwing "React is required but could not be loaded" in Vite 5-7 production builds and in Node ESM server rendering. These entries now import React statically instead of calling `require("react")` at runtime.

- [#266](https://github.com/clamstew/jods/pull/266) [`e3965a5`](https://github.com/clamstew/jods/commit/e3965a5f6514c0716cbcc2e0c335e2d90bc43d66) Thanks [@clamstew](https://github.com/clamstew)! - Scope batch frames per store and unwind only the throwing batch so nested or sibling batches stay intact. Completed batches also drop their store from the open-queue list, and a throwing subscriber restores the writing-store context.

- [#285](https://github.com/clamstew/jods/pull/285) [`993bcc6`](https://github.com/clamstew/jods/commit/993bcc69a904c72e25f6298bcda99dc079ce767b) Thanks [@clamstew](https://github.com/clamstew)! - Reuse unchanged parts of the last snapshot in `json()`, `history()` and `sync()`. After one cell changes in a 10,000-row list, `json()` is about 2x faster and a recorded `history()` write about 7x; `sync()` writes gain too. Replacing a whole array with different rows makes the next `json()` 20-70% slower. History entries now share unchanged data, so treat `entry.state` and `entry.diff` as read-only. `entry.diff` now describes exactly the two recorded states: it no longer lists every `computed()` key as added on each entry.

## 3.4.0

### Minor Changes

- [#259](https://github.com/clamstew/jods/pull/259) [`826842d`](https://github.com/clamstew/jods/commit/826842df5478697f16d4ea7b8195a659b53d6148) Thanks [@clamstew](https://github.com/clamstew)! - Let `JodsElement.render()` return a `Node` or `Node[]` so `jods/h` components can mount with `return h(...)`. The paint path uses `replaceChildren` on `this.root`. Returning `undefined` still keeps an imperative `render()`. Returning `null` or `false` clears children. Existing `jods/html` results and `static hydrate = true` stay compatible.

- [#252](https://github.com/clamstew/jods/pull/252) [`fedceda`](https://github.com/clamstew/jods/commit/fedcedab7cb9056a2f79ba647b0c07fd7bac0377) Thanks [@clamstew](https://github.com/clamstew)! - Make `jods/history` navigation state reactive. `canBack`, `canForward`, `currentIndex`, and `entries` update in the same turn as recording, travel, and `clear()`, so `JodsElement.render()`, `computed()`, and `onUpdate()` can track undo/redo without a timer. `entries` and `getEntries()` return the live entry array.

- [#244](https://github.com/clamstew/jods/pull/244) [`dbaa9e4`](https://github.com/clamstew/jods/commit/dbaa9e4f692bf5614a1f3fec80b737ae1f5bd7ce) Thanks [@clamstew](https://github.com/clamstew)! - Add opt-in `static hydrate = true` on `JodsElement` so connect can keep existing static or server-rendered Light DOM or open Declarative Shadow DOM until the first update. Development builds warn when an open Declarative Shadow DOM root is present without `static shadow = true`.

- [#265](https://github.com/clamstew/jods/pull/265) [`c625955`](https://github.com/clamstew/jods/commit/c625955f010aff234a3d478c3a1a4f878eafcb06) Thanks [@clamstew](https://github.com/clamstew)! - Improve TypeScript inference for `h()`, `JodsElement`, and `store()` computed keys. `h("button")` infers `HTMLButtonElement`, custom elements declared on `HTMLElementTagNameMap` infer their class, `JodsElement.root` is `ShadowRoot | this`, and `store({ doubled: computed(...) })` reads `doubled` as a required readonly value of the computed return type. `StoreData` is exported from `jods` so declaration emit can name the store type. Runtime output is unchanged.

### Patch Changes

- [#261](https://github.com/clamstew/jods/pull/261) [`a7370b0`](https://github.com/clamstew/jods/commit/a7370b0b24537416761ade38f4c522d9ab462455) Thanks [@clamstew](https://github.com/clamstew)! - Detect `diff()` cycles for any property name, compare shared non-cyclic references on each path, and prune deleted-key tombstones when no subscriber still holds them. `json()` also skips deleted-key tombstones.

- [#263](https://github.com/clamstew/jods/pull/263) [`6860070`](https://github.com/clamstew/jods/commit/686007024f5519c4418b43927ca990dda32be9c1) Thanks [@clamstew](https://github.com/clamstew)! - Keep the store proxy target in sync when `setState` writes keys, and warn in development when `setState` targets a read-only `computed()` key.

## 3.3.0

### Minor Changes

- [#237](https://github.com/clamstew/jods/pull/237) [`cc29673`](https://github.com/clamstew/jods/commit/cc29673a5ea471b498cbd84e5a2b845f7fe8733a) Thanks [@clamstew](https://github.com/clamstew)! - Add a lean `jods/persist/indexeddb` subpath for SSR-safe IndexedDB persistence with the same store-first ergonomics as `jods/persist/local`.

- [#234](https://github.com/clamstew/jods/pull/234) [`179ebba`](https://github.com/clamstew/jods/commit/179ebbabd0c351d24c4c70f492a02819d35910ce) Thanks [@clamstew](https://github.com/clamstew)! - Add lean `jods/persist/local` and `jods/persist/session` subpaths for SSR-safe Web Storage persistence, merge nested objects and array items on load so live `computed()` properties stay in place, and skip `__proto__`, `constructor`, and `prototype` keys when rehydrating `jods/persist` snapshots.

### Patch Changes

- [#225](https://github.com/clamstew/jods/pull/225) [`b4b3009`](https://github.com/clamstew/jods/commit/b4b30090b4e570c51903bec37cdddf4dcccd7f74) Thanks [@clamstew](https://github.com/clamstew)! - Warn in development when `JodsElement.define()` runs before `static props` or `static shadow` finishes initializing.

## 3.2.0

### Minor Changes

- [#217](https://github.com/clamstew/jods/pull/217) [`36c5088`](https://github.com/clamstew/jods/commit/36c5088dbfa365cd7414693bd251cb36d12b47e8) Thanks [@clamstew](https://github.com/clamstew)! - Auto-track jods store reads in `JodsElement.render()` so elements repaint without declaring `store` or `stores`. Explicit `store` and `stores` stay supported.

### Patch Changes

- [#221](https://github.com/clamstew/jods/pull/221) [`145f99a`](https://github.com/clamstew/jods/commit/145f99a0046b9a80422ba1c5c350da4b0470ec5d) Thanks [@clamstew](https://github.com/clamstew)! - Bump `STORE_GEN` before `store.setState()` notifies subscribers so `json(store)` inside `subscribe()`, `onUpdate()`, `jods/persist`, and `jods/sync` with `throttle: 0` sees the post-`setState` snapshot, including during `jods/history` `back()` / `forward()` / `travelTo()`. Fixes [#218](https://github.com/clamstew/jods/issues/218).

## 3.1.1

### Patch Changes

- [#206](https://github.com/clamstew/jods/pull/206) [`9411932`](https://github.com/clamstew/jods/commit/9411932996abf6a957d51ddf0ba55e0d6ee3a276) Thanks [@clamstew](https://github.com/clamstew)! - Keep recording `jods/history` edits after `back()`, `forward()`, or `travelTo()` on stores that use `computed()` properties. Fixes [#201](https://github.com/clamstew/jods/issues/201).

- [#209](https://github.com/clamstew/jods/pull/209) [`8507da2`](https://github.com/clamstew/jods/commit/8507da28e5eb6f0f69acf9a7c708d47128a21dce) Thanks [@clamstew](https://github.com/clamstew)! - Keep `json(store)` snapshots fresh for cross-store `computed()` properties when only a foreign store changes. Fixes [#203](https://github.com/clamstew/jods/issues/203).

- [#212](https://github.com/clamstew/jods/pull/212) [`6f7c781`](https://github.com/clamstew/jods/commit/6f7c781d9b4ecac34f1e81db59d2448e0b0a6869) Thanks [@clamstew](https://github.com/clamstew)! - Keep `jods/persist` metadata off the store so `"Symbol()"` no longer leaks into snapshots, and skip `computed()` properties on save and load so restoring storage does not throw. Array elements that already hold `computed()` properties are merged in place on load. Fixes [#204](https://github.com/clamstew/jods/issues/204).

- [#215](https://github.com/clamstew/jods/pull/215) [`0a61853`](https://github.com/clamstew/jods/commit/0a618535c8a7557cfd48c2009e914bce60a8c59a) Thanks [@clamstew](https://github.com/clamstew)! - Skip read-only `computed()` keys in `jods/sync` diffs and ignore them when applying patches, including nested objects and array elements. Array deletions now converge with `throttle: 0` instead of echoing a trailing `{}`. Fixes [#205](https://github.com/clamstew/jods/issues/205).

## 3.1.0

### Minor Changes

- [#190](https://github.com/clamstew/jods/pull/190) [`41d7658`](https://github.com/clamstew/jods/commit/41d76587ee31caaedcc4541743d1312e7fb2dbef) Thanks [@clamstew](https://github.com/clamstew)! - Add `JodsElement.define(tag)`, a static method that registers a custom element tag and returns the subclass constructor. It no-ops when the tag is already registered or when `customElements` is missing, so it is safe for HMR and SSR.

### Patch Changes

- [#198](https://github.com/clamstew/jods/pull/198) [`04d6d32`](https://github.com/clamstew/jods/commit/04d6d324e51ccefd75c40b9016d761ee4a6f0874) Thanks [@clamstew](https://github.com/clamstew)! - Record in-place nested object and array mutations in `jods/history`, so undo and redo restore each step instead of skipping or lagging behind the live store. Fixes [#196](https://github.com/clamstew/jods/issues/196).

- [#199](https://github.com/clamstew/jods/pull/199) [`8202c42`](https://github.com/clamstew/jods/commit/8202c425400063fef78de9b1472c99a27e5c7fb9) Thanks [@clamstew](https://github.com/clamstew)! - Evaluate top-level `computed()` keys on `onUpdate` snapshots so callbacks receive the same values as direct proxy reads ([#197](https://github.com/clamstew/jods/issues/197)). Nested computed keys stay as wrappers; `json(store)` still evaluates them.

## 3.0.0

### Major Changes

- [#170](https://github.com/clamstew/jods/pull/170) [`8f45e4b`](https://github.com/clamstew/jods/commit/8f45e4b8575a986d4ca8fb8ff89085036b1fd88e) Thanks [@clamstew](https://github.com/clamstew)! - Move batching off the store proxy onto optional `jods/batch` (v3 breaking change). `store.batch`, `store.beginBatch`, and `store.commitBatch` are removed. Import `batch`, `beginBatch`, `commitBatch`, and `isBatchActive` from `jods/batch`. `{ store }` no longer includes the batch runtime.
  
  ```js
  // before
  userStore.batch(() => {
    userStore.name = "Ada";
    userStore.age = 36;
  });
  
  // after
  import { batch } from "jods/batch";
  batch(userStore, () => {
    userStore.name = "Ada";
    userStore.age = 36;
  });
  ```
  
  Manual batches use `beginBatch(store)` and `commitBatch()` from the same entry.

## 2.4.0

### Minor Changes

- [#165](https://github.com/clamstew/jods/pull/165) [`a636d8b`](https://github.com/clamstew/jods/commit/a636d8bf8b3f01f46cbc59d2915ba4294f56ec4b) Thanks [@clamstew](https://github.com/clamstew)! - Add optional `jods/list` with `reconcileList()` for keyed Web Component lists. Rows keep DOM identity across reorder, insert, and delete. Unused apps pay 0 bytes on `jods`, `jods/element`, `jods/h`, and `jods/html`.

### Patch Changes

- [#164](https://github.com/clamstew/jods/pull/164) [`7a25a6c`](https://github.com/clamstew/jods/commit/7a25a6c05d98116ea06d2879c77095e1256a2f3c) Thanks [@clamstew](https://github.com/clamstew)! - Apply `jods/history` `throttleMs` so rapid store mutations coalesce into one trailing history entry per window, with accurate diffs and timer cleanup on navigation, `clear()`, and `destroy()`.

- [#162](https://github.com/clamstew/jods/pull/162) [`5082a7f`](https://github.com/clamstew/jods/commit/5082a7f9af4fd47c9f1f0aae6362dcb7d48a6ff4) Thanks [@clamstew](https://github.com/clamstew)! - Emit published declaration files with explicit `.js` / `.cjs` extensions so TypeScript `moduleResolution: "node16"` and `"nodenext"` can import every `jods` subpath from ESM and CJS consumers.

## 2.3.1

### Patch Changes

- [#158](https://github.com/clamstew/jods/pull/158) [`e84c870`](https://github.com/clamstew/jods/commit/e84c870ca66ba235d8937c72e5e2edfd676811c9) Thanks [@clamstew](https://github.com/clamstew)! - Deep-freeze plain-object and array `static props` defaults on `JodsElement` in development, and warn once per mutable default. Nested objects and arrays are frozen too. `store()` proxies, callbacks, and class instances stay mutable. The `jods/element` development export ships `dist/element.dev.js` and `dist/element.dev.cjs`. Production `dist/element.js` stays stripped (0 B). Closes [#156](https://github.com/clamstew/jods/issues/156).

## 2.3.0

### Minor Changes

- [#155](https://github.com/clamstew/jods/pull/155) [`bf76d3e`](https://github.com/clamstew/jods/commit/bf76d3e4852ac27f023cdddb7b1cc66f8a3ef972) Thanks [@clamstew](https://github.com/clamstew)! - Add plain-object `static props` on `JodsElement` (`jods/element`). Defaults infer string, number, and boolean attributes, keep objects as JS-only fields, and install reactive setters. Closes [#133](https://github.com/clamstew/jods/issues/133).

## 2.2.0

### Minor Changes

- [#150](https://github.com/clamstew/jods/pull/150) [`edf5aaf`](https://github.com/clamstew/jods/commit/edf5aaffc0c00eb741cac0aaca5cb4028ebf0b1c) Thanks [@clamstew](https://github.com/clamstew)! - `JodsElement.render()` can return an `html\`...\`` result. The element mounts it through `Symbol.for("jods.render")`. `jods/element` and `jods/html` stay separate entries.

### Patch Changes

- [#151](https://github.com/clamstew/jods/pull/151) [`25abae0`](https://github.com/clamstew/jods/commit/25abae0f0d4a9c2c9845a0afe281a844c58dd285) Thanks [@clamstew](https://github.com/clamstew)! - Fix `jods/sync` `patch()` so it applies `diff()` output for arrays and `{ __added }` / `{ __removed }` markers. Remote stores now receive real array values instead of raw diff objects. Trailing array removals shrink length. `__proto__`, `constructor`, and `prototype` keys are ignored.

## 2.1.1

### Patch Changes

- [#97](https://github.com/clamstew/jods/pull/97) [`2e22acb`](https://github.com/clamstew/jods/commit/2e22acb3f3aca0765e8d1c7cc9c1495598eb05e2) Thanks [@clamstew](https://github.com/clamstew)! - Fix `store.batch` so subscribers that only read computed properties are notified once when a dependency is written inside the batch (regression from the [#97](https://github.com/clamstew/jods/issues/97) nested-roots catch-up filter). Unrelated key/computed trackers stay quiet; batched writes still coalesce to a single notification.

- [#97](https://github.com/clamstew/jods/pull/97) [`9ed398e`](https://github.com/clamstew/jods/commit/9ed398eeddf74d47aa57f1fc82980f70919bbdf5) Thanks [@clamstew](https://github.com/clamstew)! - `store.batch` / `beginBatch`…`commitBatch` plain-write hot path no longer records every change in the batch Map or bumps `STORE_GEN` per write (notify once at flush). Settable computeds inside a batch still defer through the changes Map and now stay correct when a computed key is replaced mid-batch (signal + target stay in sync). Batches are scoped per store so writes to another store inside `s1.batch(...)` still notify that store's subscribers. Batch flush only notifies dependency-tracked subscribers for nested roots dirtied in the batch (not every tracked key). Nested `json()` dirty tracking accumulates multiple roots so sequential nested writes under different keys stay visible.

- [#99](https://github.com/clamstew/jods/pull/99) [`6646bdc`](https://github.com/clamstew/jods/commit/6646bdccacc4d735d2db6578011b51490e5a621b) Thanks [@clamstew](https://github.com/clamstew)! - Computed read-after-write is faster (getTrap resolves computed keys earlier; plain-key notify COW-patches when the changed key is not itself computed). Subscriber snapshots keep computed keys, getState/json subscribers are not double-notified, and computeds assigned via `setState` / mid-recompute reads are invoked correctly.

- [#100](https://github.com/clamstew/jods/pull/100) [`96ddf09`](https://github.com/clamstew/jods/commit/96ddf092c5d838280c1bc73eac32622776ba1fa6) Thanks [@clamstew](https://github.com/clamstew)! - Nested child-proxy caching for deep writes: repeated reads reuse the same child proxy. Moved or shared subtrees refresh path attribution so nested writes still notify the correct root key and `json()` stays current.

- [#108](https://github.com/clamstew/jods/pull/108) [`aa930e8`](https://github.com/clamstew/jods/commit/aa930e8bf78b6d5c8192db5f1c533d08b7902fb8) Thanks [@clamstew](https://github.com/clamstew)! - `JodsElement` paints once on connect and coalesces follow-up paints across bound stores.
  Store notifications go through `update()`, so an overridden `update()` still schedules them.
  `render()` re-tracks the keys it reads on every paint, including when `update()` is overridden to call `_paint()`. Keys from branches that are no longer read stop notifying.
  `update()` and observed attributes during the connect paint do not schedule another paint. A jods store write during the first connect paint does not repaint.
  A reconnect or later paint that writes a store it reads follows up once.
  If a store `subscribe()` throws, the error is reported and the element unsubscribes without calling `ondisconnect()`.
  A `render()` that keeps calling `update()` is still stopped by the spin cap of 8, including with the `requestAnimationFrame` recipe.
  With the default `update()`, store notifications still paint when a subclass stores its own value in `_queued`.

- [#97](https://github.com/clamstew/jods/pull/97) [`ed98ec0`](https://github.com/clamstew/jods/commit/ed98ec0c35111b1ed5ca71a4ffd859fa0896a9db) Thanks [@clamstew](https://github.com/clamstew)! - Subscriber notify dedupe: seed trackingCallback `__gen` at subscribe and bump `STORE_GEN` before signal write so key-tracking subscribers fire once per write. Nested `json()` marks multiple dirtied roots when needed so sequential nested writes under different keys are not dropped from the snapshot.

- [#94](https://github.com/clamstew/jods/pull/94) [`7081707`](https://github.com/clamstew/jods/commit/7081707a18156645d13159d3ecd5072d54c62e07) Thanks [@clamstew](https://github.com/clamstew)! - Speed up shallow writes by skipping eager `getState` snapshots before/after each set. Notify builds a cheap copy-on-write snapshot from the last delivered state (or a full snapshot when computeds are present), which cuts allocation on the hot path while preserving `(state, previousState)` semantics for subscribers, history, batch, nested notify ([#72](https://github.com/clamstew/jods/issues/72)), and `json()` structural sharing.
  
  `pb` is advanced before subscribers run (so writes inside a listener stick), restored via `try/finally` if a listener throws, refreshed on nested root-signal replacements (array mutators / depth-1 deletes), and kept private from the object handed to subscribers.
  
  `setState` matches main’s bulk-update semantics: no notify on no-ops, own keys only, skips read-only computed keys, and notifies only matching dependency subscribers plus globals.

- [#101](https://github.com/clamstew/jods/pull/101) [`24a6792`](https://github.com/clamstew/jods/commit/24a67922fbfe248e82a20c784f2bb1dd7ab93a7d) Thanks [@clamstew](https://github.com/clamstew)! - Fix stacked review findings: single notify for nested/array/setState writes, advance snapshots before signal delivery so in-subscriber writes and throws stay consistent, allow writes during batch flush to notify, restore nested `__isProxy` `in` checks, drop cyclic parent-version walks, store raw values in setState, and keep computed-on-plain-key assignment working with settable setters.

## 2.1.0

### Minor Changes

- [#140](https://github.com/clamstew/jods/pull/140) [`ae2a6dc`](https://github.com/clamstew/jods/commit/ae2a6dc44a34a1f0a414049fd124a212b7e53885) Thanks [@clamstew](https://github.com/clamstew)! - Add optional `jods/h` hyperscript (`h(tag, props?, ...children)`) and `jods/html` tagged-template `html` + in-place `render`. Separate entries so unused apps pay 0 bytes on `{ store }` and `jods/element`. `jods/h` is HTML-only; `jods/html` updates drop zones in place, including partial attribute interpolation, properties, boolean attributes, and event listeners.

- [#130](https://github.com/clamstew/jods/pull/130) [`90c6feb`](https://github.com/clamstew/jods/commit/90c6feb599febea5e98e3e0cb792962fd58ae859) Thanks [@clamstew](https://github.com/clamstew)! - Upgrade optional integration dependencies while keeping broad peer ranges.
  
  - React / React DOM → 19.3.x (peer remains `react >= 16.8`)
  - Preact → 11.3.x for development/tests (peer remains `preact >= 10`)
  - Remix (`@remix-run/*`) → 2.17.5 (peer remains `@remix-run/react >= 1`)
  - Zod → 4.6.x for development/tests (peer remains `zod >= 3`)
  - Related types and testing libraries updated; TypeScript → 5.9.x with matching `@typescript-eslint`
  
  Behavior notes: Preact 11 defers `useEffect` cleanup until after paint (tests/apps that assert sync cleanup on unmount may need to flush). Zod 4 drops object `.deepPartial()` — use `z.deepPartial(schema)` or Zod's recommended alternatives; `j`/`jod` still forward through Zod's `z`.

- [#131](https://github.com/clamstew/jods/pull/131) [`a633959`](https://github.com/clamstew/jods/commit/a63395994f6f723b5a9cb3360efe5c8b0b21b5bf) Thanks [@clamstew](https://github.com/clamstew)! - Add optional `jods/react-router` integration for React Router framework-mode apps (loaders, actions, hydration, fetcher forms).
  
  Mirrors the existing `jods/remix` API against the `react-router` package (`>=7`, developed/tested on 8.x). Remix support is unchanged. Tree-shakeable subpath with matching `exports` / `typesVersions` declaration files.
  
  Also externalize `react-router` and `@remix-run/*` from the Vite lib build so framework peers are not bundled into optional entries, and set TypeScript `moduleResolution` to `bundler` so React Router 8’s `exports`-based types resolve during type-check (consumer `dist/*.d.ts` node16 issues remain [#118](https://github.com/clamstew/jods/issues/118)).

### Patch Changes

- [#121](https://github.com/clamstew/jods/pull/121) [`3b75040`](https://github.com/clamstew/jods/commit/3b750402c6e57fcd6b52b80eba79ca1fc70ac633) Thanks [@clamstew](https://github.com/clamstew)! - Fix stale `computed()` values and duplicate or missing store notifications.
  
  - `computed()` values are now fresh when read inside `batch()`, after array changes such as `push`, `pop`, and `length =`, and after a nested value is replaced with a `computed()`.
  - Computeds and subscribers now see nested and top-level deletes of values they read, including a key that is deleted and later added back.
  - Store subscribers now run once per write. Before, the first write, and some later writes, could notify twice.
  - `json(s)` rebuilds every top-level key that had a nested write, delete, or array change since the previous snapshot, including writes to more than one key and writes inside `batch()`. Unchanged nested keys keep their previous snapshot identity.
  - Snapshot intent is taken only from the subscriber parameter list (named parameters, including destructured parameters, rest, and defaults). Body text such as `!=`, `"loading..."`, `"arguments"`, `(x = 1)`, or `...` no longer treats a computed-only subscriber as a whole-store reader.
  - Nested writes, including `push` and index assignment, now deliver the same plain structuredClone-safe snapshot as top-level assignment.
  - A nested assignment, nested delete, or array mutator on another store inside a subscriber is visible to earlier subscribers on the same notify wave.
  - A subscriber that reads another store and writes it (assignment, nested assignment, or `setState`) runs again and sees the value it wrote.
  - Subscriber dependencies are re-tracked on every notification. Keys and computeds a subscriber starts reading after a condition flips are picked up, and keys or computeds it stops reading no longer notify it.
  - If a subscriber throws, the error is rethrown to the code that made the change, and later subscribers still run.
  - `computed()` values that read `store.getState()` or `JSON.stringify(store)` stay fresh after later writes, including nested writes. Store subscribers that call `getState()` are notified on unrelated key changes.
  - A saved reference to a top-level array stays attached to the store after mutators, so later changes through that reference update `store`, `json()`, and `getState()`. Nested writes keep the same array or object identity on `store`, `getState()`, and `computed()` reads of that key.
  - `history()` records repeated in-place array mutations such as `push`, `pop`, and `splice`, so `back()` can restore the earlier array. A single in-place mutation is still not recorded as its own undo step, matching main: after one `push` on `[1, 2]`, `getEntries()` still has only the initial entry and `back()` leaves `[1, 2, 3]`.
  - `json()` rebuilds a nested object after an own property named like an inherited `Object.prototype` property is deleted, including `toString`, `hasOwnProperty`, and `valueOf`.
  - `batch()` and `beginBatch()` keep working when state contains a `BigInt` or another value `JSON.stringify` cannot represent. The previous snapshot keeps pre-batch values for shared plain array and object references, including cycles, holes in sparse arrays, symbol keys, null prototypes, and an own `__proto__` property. Getters are not called while that snapshot is copied. If the copy fails, batching is cleared and later notifications still run. A `Date`, `Map`, `Set`, or class instance is not copied, so a subscriber can see its post-batch contents in the previous snapshot.

- [#134](https://github.com/clamstew/jods/pull/134) [`8ca45d0`](https://github.com/clamstew/jods/commit/8ca45d0ca294602fce064526aa951cd3db4bc231) Thanks [@clamstew](https://github.com/clamstew)! - Use `pnpm run build` in the `prepublishOnly` script so publish matches the repo’s package manager.

- [#103](https://github.com/clamstew/jods/pull/103) [`fb957be`](https://github.com/clamstew/jods/commit/fb957be1f65283e7dbd400540772135dd5785c9a) Thanks [@clamstew](https://github.com/clamstew)! - Low-risk bundle size wins from the size audit:
  
  - Externalize Remix (`@remix-run/react`, `@remix-run/node`) and Zod from published bundles (already optional peerDependencies)
  - Minify published ESM with esbuild (`minify: "esbuild"`)
  - Gate history debug on `NODE_ENV` and use empty `Symbol()` descriptions
  - Safer production strip of `debug.*` call sites (parent-aware AST removal; no string-literal corruption)

- [#107](https://github.com/clamstew/jods/pull/107) [`9503c93`](https://github.com/clamstew/jods/commit/9503c931fec57c6de7c1923f6227c7de488ff94f) Thanks [@clamstew](https://github.com/clamstew)! - Re-track `store.subscribe` dependencies on every notification so conditional reads (and newly accessed keys) notify correctly. Throwing during the initial subscribe call cleans up and no longer leaves a stuck busy/tracking state. `getState()` during a subscriber run marks that subscriber global. Deleted keys stay tombstoned so in-check computeds update after re-add, including revive with `undefined` and `setState`. `subscribe(fn, { skipInitialCall: true })` notifies on later writes. Writes made while a subscriber is running re-notify that subscriber once so clamps and nested `setState` / `batch` updates are observed, without repeating the write more times than a single follow-up.

## 2.0.0

### Major Changes

- [#61](https://github.com/clamstew/jods/pull/61) [`b0debca`](https://github.com/clamstew/jods/commit/b0debca4af26c5e1748cc3da1a09bc7957e6e6d0) Thanks [@clamstew](https://github.com/clamstew)! - ## 2.0.0
  
  Breaking release since **1.1.6**: optional APIs move to subpath entries so a typical `store` / `computed` / `json` consumer no longer pays for history, persistence, or sync. Also ships `jods/stream` and development-only serializability warnings.
  
  ### BREAKING: import path changes
  
  `history`, `persist` (and related helpers), persist storage adapters, and `sync` (and related helpers) are **no longer exported from the main `jods` entry**. There are no compatibility re-exports (those would defeat the bundle-size win).
  
  | Before | After |
  | --- | --- |
  | `import { history } from "jods"` | `import { history } from "jods/history"` |
  | `import { persist, getPersisted, clearPersisted, … } from "jods"` | `import { persist, getPersisted, clearPersisted, … } from "jods/persist"` |
  | `import { createIndexedDBStorage, createAPIStorage, … } from "jods"` / `jods/persist` | `import { … } from "jods/persist/adapters"` |
  | `import { sync, patch, … } from "jods"` | `import { sync, patch, … } from "jods/sync"` |
  
  Still on the main entry: `store`, `onUpdate`, `computed` / `isComputed`, `json`, `diff`, batch helpers, and related core types. Framework packages (`jods/react`, `jods/preact`, `jods/remix`) and `jods/zod` are unchanged as separate entries.
  
  See the docs migration page: [Migrating to 2.0](https://jods.run/migration-2.0) (or `docs/docs/migration-2.0.md` in this repo).
  
  ### New: `jods/stream`
  
  One-way event streaming over NDJSON / custom transports (`stream`, `fromLineStream`, `streamFromBroadcastChannel`, …). Import from `jods/stream` only — it is not part of the main entry.
  
  ### New: development serializability warnings
  
  In development, `store()` warns (does not throw) when non-JSON-serializable values are assigned (functions, `Map`/`Set`/`Date`, symbols, `BigInt`, `undefined`, `NaN`/`Infinity`, circular refs). Production builds strip these checks via `NODE_ENV` + the debug strip plugin. Fixes [#25](https://github.com/clamstew/jods/issues/25).
  
  ### Bundle size
  
  Full main entry (gzip, size-limit): about **11.4 kB → 5.7–5.8 kB**. Optional features are paid only when imported:
  
  - `jods/history` ≈ 2.2 kB gz
  - `jods/persist` ≈ 2.4 kB gz
  - `jods/persist/adapters` ≈ 1.4 kB gz
  - `jods/sync` ≈ 3.2 kB gz
  - `jods/stream` ≈ 1.9 kB gz
  
  ### Other fixes since 1.1.6
  
  - Production builds bake `NODE_ENV=production` and strip `debug.*` call sites via `vite.strip-debug.js` so browsers do not see `process.env` or debug noise.
  - Remove leftover `console.log` noise and dead React-context scheduling from core.

### Minor Changes

- [#87](https://github.com/clamstew/jods/pull/87) [`9d94c20`](https://github.com/clamstew/jods/commit/9d94c205040790297171c005c9ed4230b6752b87) Thanks [@clamstew](https://github.com/clamstew)! - Add optional `jods/element` subpath with a tiny `JodsElement` base class (and `define` helper) for plain Web Components: one-time `build(root)`, optional `static shadow`, `update()` / attribute re-render, try/catch + spin-capped `render`, subscribe on connect / unsubscribe on disconnect, coalesce renders via `queueMicrotask`. Tree-shaken entry — does not affect `{ store }` size.

### Patch Changes

- [#77](https://github.com/clamstew/jods/pull/77) [`c6e34d7`](https://github.com/clamstew/jods/commit/c6e34d79f29e4f3270b571d0dad4252beed34a3d) Thanks [@clamstew](https://github.com/clamstew)! - `store.batch` / `beginBatch`…`commitBatch` now notify each subscriber once per outermost batch instead of once per write. Signal writes defer callbacks while a batch is open (including nested property writes), then flush a single coalesced notification when the batch ends. Also stops re-applying already-applied top-level values at commit, which shrinks the `{ store }` bundle slightly.

- [#75](https://github.com/clamstew/jods/pull/75) [`bae0cc8`](https://github.com/clamstew/jods/commit/bae0cc8ca98f1bfd6b3308522c9f6e0083457984) Thanks [@clamstew](https://github.com/clamstew)! - Remove stray `console.log` from `computed` dirty-flag updates and tighten the getter's global-`this` check so production builds stay free of debug output (aligned with `vite.strip-debug.js`).

- [#109](https://github.com/clamstew/jods/pull/109) [`d352134`](https://github.com/clamstew/jods/commit/d35213447f45d1cb3e6c6a72607372792945e308) Thanks [@clamstew](https://github.com/clamstew)! - Unify `ComputedValue` into a single type shared across package entries (`jods`, `jods/react`, `jods/preact`, and `src/types`) and update `store()` JSDoc to remove stale `as any` guidance for assigning `computed()`.

- [#110](https://github.com/clamstew/jods/pull/110) [`b7aa6ed`](https://github.com/clamstew/jods/commit/b7aa6ede9c5a11a795560a59e998b4b6b240a8db) Thanks [@clamstew](https://github.com/clamstew)! - Docs: align time-travel API docs with `jods/history`, fix broken links/sidebar orphans, mention `jods/element` in intro and the main entry comment, and harden homepage hero hydration against color-mode mismatch.

- [#125](https://github.com/clamstew/jods/pull/125) [`a5582c8`](https://github.com/clamstew/jods/commit/a5582c873aa41ce447997c13bf9a3b17dcebfe49) Thanks [@clamstew](https://github.com/clamstew)! - Build `dist/` during git/GitHub installs via a `prepare` script so `jods` and `jods/element` resolve without publishing to npm.

- [#106](https://github.com/clamstew/jods/pull/106) [`5267d7e`](https://github.com/clamstew/jods/commit/5267d7ee3fddb73b010e637e40d6190a6afcb6a3) Thanks [@clamstew](https://github.com/clamstew)! - Default `jods/history` to `active: true` so production builds record entries and support undo/redo without passing `{ active: true }`. Pass `{ active: false }` to opt out.

- [#78](https://github.com/clamstew/jods/pull/78) [`9ea3efd`](https://github.com/clamstew/jods/commit/9ea3efdb89bb57e04f3c1c734ae3d93b2b9228c1) Thanks [@clamstew](https://github.com/clamstew)! - Perf: cache `json()` snapshots with structural sharing (reuses [#79](https://github.com/clamstew/jods/issues/79)/[#80](https://github.com/clamstew/jods/issues/80) notifyGeneration + nested dirty keys; cache stays in tree-shakeable `json`). Repeated `json(store)` with no writes returns the same root object. Treat snapshots as read-only. Fixes [#71](https://github.com/clamstew/jods/issues/71).

- [#79](https://github.com/clamstew/jods/pull/79) [`a971129`](https://github.com/clamstew/jods/commit/a971129525cb54c919c2d30b97d0ba5e429cf58b) Thanks [@clamstew](https://github.com/clamstew)! - Fix `store.subscribe()` so whole-store / root-key subscribers are notified on in-place nested writes (and deep deletes / nested array mutations), without cloning parent objects up the chain. Nested notify uses a shared snapshot path (no per-subscriber proxy spread) so the deep-write bench stays competitive while keeping [#72](https://github.com/clamstew/jods/issues/72) semantics. Tracking: [#68](https://github.com/clamstew/jods/issues/68) / [#72](https://github.com/clamstew/jods/issues/72).

- [#80](https://github.com/clamstew/jods/pull/80) [`57de50d`](https://github.com/clamstew/jods/commit/57de50ded434dbf5526683eb8dd33caadd7ff9c9) Thanks [@clamstew](https://github.com/clamstew)! - Perf: drop unused `makeReactive` from the get trap (dead after nested live-proxy work in [#79](https://github.com/clamstew/jods/issues/79)). Shared-snapshot notify for [#69](https://github.com/clamstew/jods/issues/69) landed on main via [#79](https://github.com/clamstew/jods/issues/79); this PR keeps the regression tests and shrinks the `{ store }` import (~4.3 kB → ~3.87 kB gzip). Refs [#69](https://github.com/clamstew/jods/issues/69).

- [#76](https://github.com/clamstew/jods/pull/76) [`aa77536`](https://github.com/clamstew/jods/commit/aa7753646b560c3702e17ae14d9bd967768542f1) Thanks [@clamstew](https://github.com/clamstew)! - Shrink the gzipped size of a minimal `import { store } from "jods"` by about 17% (≈4.55 kB → ≈3.74 kB via size-limit / esbuild minify + gzip).
  
  - Attach `batch` / `beginBatch` / `commitBatch` as non-enumerable proxy-target properties so snapshots and subscribers no longer need delete-cleanup of those methods
  - Move the computed-definition registry behind a hook installed by `jods/history`, so store-only apps do not pay for history bookkeeping
  - Split `isComputed` / `markAllComputedDirty` into `computed-value.ts` so the `computed()` factory tree-shakes out of a `{ store }` import
  - Slim `batch.ts` (drop WeakRef/named-batch/debug noise and redundant computed force-eval); leave notification coalescing to [#70](https://github.com/clamstew/jods/issues/70)
