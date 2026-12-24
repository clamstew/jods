# jods benchmarks

Reproducible runtime and bundle-size comparisons of **jods** vs **Valtio**, with **Zustand**, **Preact signals**, and **valtio-reactive** `computed` as reference points.

These files are **not** published (`package.json` `"files"` is only `dist`).

## Run

From the repo root (after `pnpm install`):

```bash
pnpm bench
```

This runs:

1. `vitest bench` for runtime suites in `runtime.bench.ts`
2. `node bench/bundle-size.mjs` for gzipped minimal-import sizes

Or separately:

```bash
pnpm bench:runtime
pnpm bench:size
```

Results are recorded in [`docs/docs/benchmarks.md`](../docs/docs/benchmarks.md). Re-run on your machine before updating that page — only publish numbers you measured.

Sizes are the exception: `node scripts/sizes/write.mjs` measures them, writes [`sizes.json`](./sizes.json) and updates the docs.
