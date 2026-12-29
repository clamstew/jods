# Web Components scorecard fixtures

The same two fixtures in eight libraries. `node scripts/sizes/measure-wc.mjs --history` measures their size and lines of code for [bench/wc-history.json](../wc-history.json), the scorecard from [#683](https://github.com/clamstew/jods/issues/683).

```bash
pnpm --dir bench/wc install
pnpm --dir bench/wc exec playwright-core install chromium
pnpm --dir bench/wc measure          # adds every published release from 6.0.0 that is missing
pnpm --dir bench/wc measure 6.2.1    # measures one release again
```

The competitor libraries are pinned in the `devDependencies` of this folder's private `package.json`, so they stay out of the root manifest and the published package.

## Fixtures

- **counter**: `<my-counter>` has a `<button>` and a `<b>` with the count. The count starts at 0 and each click adds 1.
- **app**: `<todo-app>` and `<todo-count>` sit in separate parts of the page.
  - A `<form>` with `<input name="text">` and an Add button. Submitting adds the trimmed text and clears the input. Empty text is ignored.
  - A `<nav>` with the filter buttons `all`, `active` and `done`.
  - A `<ul>` with one `<li>` per visible item: a checkbox, a `<span>` with the text, and a Remove button.
  - A `<p>` in `<todo-app>` and a `<span>` in `<todo-count>` that both show `<n> left`, the number of open items.

## Method

- **Size** (`size_gzip_b`): esbuild bundles and minifies each fixture as an ES module for the browser (target `es2022`, production `NODE_ENV`), then zlib gzips it at level 9. Stencil fixtures are compiled by Stencil first. The `scripts/sizes/wc-history.mjs` header has the details.
- **Check**: `scripts/sizes/wc-check.mjs` runs every bundle in Chromium. A size is recorded only if that bundle passes.
- **Lines of code** (`loc`): non-blank, non-comment lines of the fixture source after formatting with Prettier defaults.
- **Shared state**: each library uses what ships in its own package. jods and Hybrids use their store, FAST Element uses observable properties, and Lume Element uses Solid signals. Lit, Atomico, Stencil and Web Component Base share a module object with an `EventTarget`.
- **Rows**: a tick must stay with its item when a row leaves a filtered list. Lit uses `live()` for this, and Web Component Base, which has no keys, resets the checkbox before updating.
