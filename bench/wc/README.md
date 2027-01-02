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

## Runtime benchmark

Shared, repeatable real-browser benchmark comparing `jods` against other Web Components libraries for the per-release scorecard in `bench/wc-history.json` (issue #683).

### Libraries compared

Exact versions are shared with the #686 size/LOC pass in `bench/wc/package.json` and `bench/wc/pnpm-lock.yaml`:

- `jods` (`jods + jods/element + jods/h + jods/list`) - current repo build (`dist/`)
- `jods` (`jods + jods/element + jods/html`) - current repo build (`dist/`)
- `Lit` (`lit@3.3.3` + `lit/directives/repeat.js`)
- `FAST Element` (`@microsoft/fast-element@3.1.4`)
- `Hybrids` (`hybrids@9.2.3`)
- `Atomico` (`atomico@2.2.0`)
- `Stencil` (`@stencil/core@4.45.8`, compiled via `dist-custom-elements` with `externalRuntime: false`)
- `Lume Element` (`@lume/element@0.17.1` + `solid-js@1.9.21`)
- `Web Component Base` (`web-component-base@6.2.1`)

### How to run

Build `jods` first, then run the benchmark:

```bash
pnpm build
pnpm bench:wc
```

Options:

- `--rounds N` - number of interleaved rounds / samples per library (default: `11`)
- `--warmup N` - discarded warmup iterations inside each fresh page (default: `3`)
- `--only id1,id2` - run a subset of fixture IDs (skips writing `bench/wc-history.json`)
- `--no-write` - print results without updating `bench/wc/results.json` or `bench/wc-history.json`
- `--reinstall` - force a clean install of pinned competitor packages in the OS temp directory

External packages are installed into `<tmpdir>/jods-wc-bench-deps` so the repository `pnpm-lock.yaml` and bundle budgets stay untouched.

### Methodology

- Every library implements the same Light DOM custom element `<x-bench>` rendering a keyed `<table><tbody>` of `<tr><td>id</td><td>label</td></tr>` rows using its own idiomatic API.
- Note: Lume Element's fixture uses Solid's `<Index>` and is index-based rather than keyed, so its swap updates the text of existing rows and moves no rows.
- Fixtures are bundled for production with `esbuild` (minified ESM, `NODE_ENV=production`). Stencil is compiled with `@stencil/core` first, then bundled.
- Each round opens a fresh headless Chrome page per library in a rotated order to reduce thermal and CPU-drift bias.
- `jods-html-control` runs an identical copy of the `jods-html` fixture interleaved in every round as an A/A control. The spread between `jods-html` and `jods-html-control` is reported as the run's noise floor in `bench/wc/results.json` (`control_spread`) and console output, and is excluded from `bench/wc-history.json`. Differences smaller than the control spread should be treated as noise.
- Each page runs 3 discarded warmup iterations of all operations, then measures:
  - `create1k` - render 1,000 rows from empty
  - `update1k` - append `"!"` to every row's label
  - `swap` - swap row 2 (index 1) and row 999 (index 998)
  - `clear` - remove all 1,000 rows
  - `tickOne` - append `"!"` to one row's label (index 500) in 1,000 rows
  - `removeOne` - remove one middle row (index 500) from 1,000 rows
- Every timed operation waits for the library to commit DOM changes, verifies the resulting DOM text/row count, and forces layout (`void document.body.offsetHeight`) before stopping the timer.
- Reported numbers are the **median** across all rounds, with `min..max` and raw samples saved in `bench/wc/results.json`.
- `bench/wc-history.json` follows schema v1 from issue #683. Any unmeasured field is recorded as `null` with an explicit entry in `not_measured`.

### How to read results and losses

- Lower milliseconds is better.
- Report losses as plainly as wins. If `jods` is slower than another library on `create1k` or `update1k`, treat it as a real signal rather than tuning the benchmark to hide it.
- **Scheduler note (`uses_raf`):** Libraries that batch DOM commits on `requestAnimationFrame` (such as FAST Element and Stencil) do not get charged the ~16 ms idle vsync wait between a state write and the frame callback. Before any fixture module loads, the harness installs a lightweight `window.requestAnimationFrame` hook (covering libraries like FAST Element that cache `rAF` at import time) to record when the library's first frame callback starts, awaits the framework commit point (such as FAST `Updates.next()` or Lit `updateComplete`, plus DOM verification), forces layout, and subtracts the idle gap between the end of the synchronous write + microtasks and the start of that frame callback. Microtask-scheduled libraries never call `requestAnimationFrame` during an operation, so their subtraction is 0 ms. `bench/wc/results.json` still flags `uses_raf` for transparency.
- **Reuse of #686 fixtures:** The runtime runner reuses #686's `bench/wc/package.json` and `bench/wc/pnpm-lock.yaml` so both passes benchmark identical pinned versions. None of the #686 component sources (`bench/wc/<lib>/counter.*` and `bench/wc/<lib>/app.*`) can be imported directly for the 1,000-row table ops: `counter.*` has no list; `app.*` is a two-element todo app (`<todo-app>` + `<todo-count>`) whose state is module-private in 7 of 8 libraries (`jods`, `lit`, `fast`, `hybrids`, `atomico`, `lume`, `web-component-base`), with no programmatic `set`/`updateAll`/`swap`/`tickOne`/`removeOne` hooks; modifying those files to export hooks would alter their `size_gzip_b.app` and `loc.app` scorecard values; `lit/app.js` intentionally uses unkeyed `.map()` + `live()` rather than keyed `repeat()`; `stencil/app/todo-app.tsx` renders a shadow-DOM todo app rather than a keyed table; and `jods-h` (`jods/h` + `jods/list`) has no #686 `app.*` counterpart. Keeping the keyed table fixtures in `bench/wc/fixtures/<id>/` leaves #686's size/LOC fixtures untouched while both passes merge into one record per jods release.
