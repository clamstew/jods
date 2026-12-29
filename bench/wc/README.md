# Web Components Runtime Benchmark

Shared, repeatable real-browser benchmark comparing `jods` against other Web Components libraries for the per-release scorecard in `bench/wc-history.json` (issue #683).

## Libraries compared

Exact versions are pinned in `bench/wc/packages.json`:

- `jods` (`jods + jods/element + jods/h + jods/list`) - current repo build (`dist/`)
- `jods` (`jods + jods/element + jods/html`) - current repo build (`dist/`)
- `Lit` (`lit@3.3.3` + `lit/directives/repeat.js`)
- `FAST Element` (`@microsoft/fast-element@3.1.4`)
- `Hybrids` (`hybrids@9.2.3`)
- `Atomico` (`atomico@2.2.0`)
- `Stencil` (`@stencil/core@4.45.8`, compiled via `dist-custom-elements` with `externalRuntime: false`)
- `Lume Element` (`@lume/element@0.17.1` + `solid-js@1.9.9`)
- `Web Component Base` (`web-component-base@6.2.1`)

## How to run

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

## Methodology

- Every library implements the same Light DOM custom element `<x-bench>` rendering a keyed `<table><tbody>` of `<tr><td>id</td><td>label</td></tr>` rows using its own idiomatic API.
- Fixtures are bundled for production with `esbuild` (minified ESM, `NODE_ENV=production`). Stencil is compiled with `@stencil/core` first, then bundled.
- Each round opens a fresh headless Chrome page per library in a rotated order to reduce thermal and CPU-drift bias.
- Each page runs 3 discarded warmup iterations of all operations, then measures:
  - `create1k` - render 1,000 rows from empty
  - `update1k` - append `"!"` to every row's label
  - `swap` - swap row 2 (index 1) and row 999 (index 998)
  - `clear` - remove all 1,000 rows
- Every timed operation waits for the library to commit DOM changes, verifies the resulting DOM text/row count, and forces layout (`void document.body.offsetHeight`) before stopping the timer.
- Reported numbers are the **median** across all rounds, with `min..max` and raw samples saved in `bench/wc/results.json`.
- `bench/wc-history.json` follows schema v1 from issue #683. Any unmeasured field is recorded as `null` with an explicit entry in `not_measured`.

## How to read results and losses

- Lower milliseconds is better.
- Report losses as plainly as wins. If `jods` is slower than another library on `create1k` or `update1k`, treat it as a real signal rather than tuning the benchmark to hide it.
- **Scheduler note (`uses_raf`):** Libraries that batch DOM commits on `requestAnimationFrame` (such as FAST Element and Stencil) include the browser's frame-wait latency (~16 ms at 60 Hz) between a state write and the committed DOM, whereas microtask-scheduled libraries commit in the same tick. `bench/wc/results.json` flags `uses_raf` so this difference is visible.
- **Swapping fixtures:** Each fixture lives in `bench/wc/fixtures/<id>/` and only needs to mount `<x-bench>` and expose `window.bench = { set, updateAll, swap }`, making it straightforward to align with shared size/LOC fixtures as they land.
