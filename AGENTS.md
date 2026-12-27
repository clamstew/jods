# AGENTS.md

Guidance for coding agents working in **jods** (JSON Dynamics System).

What jods is for, and what wins when goals conflict: [CONSTITUTION.md](./CONSTITUTION.md). Read it before proposing a feature or a trade-off.

Human contributors: see [CONTRIBUTING.md](./CONTRIBUTING.md) for the full process. Prefer this file for setup, layout, and commands; prefer CONTRIBUTING for review and PR detail.

## What this is

jods is a **zero-dependency**, experimental reactive state library for the browser. Core ideas: tiny `store`, subscriptions, `computed`, `json()` snapshots, `diff`, plus optional entries for batch, history, persist, sync, stream, Zod, React/Preact/Remix, and Web Components (`jods/element`).

Maintainer: **Clay Stewart**. He merges pull requests. **Do not merge PRs or change repository settings** (visibility, branch protection, required checks, approvals) unless he explicitly asks.

## Package manager

Use **pnpm** (`packageManager`: `pnpm@10.11.0`). Do not switch to npm/yarn for installs or scripts.

```bash
pnpm install
```

## Layout

| Path | Role |
| --- | --- |
| `src/` | Library source (`src/index.ts` is the main entry) |
| `src/core/` | Store runtime only (`store`, traps, `batch-hook`, computed helpers) |
| `src/computed/`, `src/json/`, `src/life-cycle/` | Main-entry helpers re-exported from `src/index.ts` |
| `src/batch/` | Optional `jods/batch` runtime |
| `src/diff/` | `diff()` on `jods` and on `jods/diff` |
| `src/i18n/` | Optional `jods/i18n` runtime |
| `src/context/` | Optional `jods/context` runtime |
| `src/history/` | Optional `jods/history` runtime |
| `src/frameworks/` | React, Preact, Remix hooks |
| `src/__tests__/` | Unit and integration tests (Vitest) |
| `src/test/` | Shared test helpers |
| `dist/` | Build output (published `files`) |
| `docs/` | Docusaurus site (`docs/docs/` content) |
| `examples/` | Standalone usage examples |
| `.changeset/` | Changeset files for releases |
| `bench/` | Runtime and bundle-size benchmarks |
| `formal/` | Formal checks: models of `sync` and `persist`, compared with the real build |
| `packages/mcp/` | The MCP server for agents |
| `scripts/` | CI helpers (changeset check, size summary, debug strip, GitHub-install prepare) |
| `.github/workflows/` | CI, release, docs deploy, benchmarks, Claude |
| `.cursor/rules/` | Cursor-only rules (see also this file) |
| `.size-limit.json` | Gzip size budgets enforced by `pnpm size` |

### Public package entry points

From `package.json` `exports` (import as `jods`, `jods/react`, etc.):

- `.`: main (`store`, `json`, `computed`, `diff`, …)
- `./react`, `./preact`, `./remix`
- `./zod`
- `./history`, `./persist`, `./persist/local`, `./persist/session`, `./persist/indexeddb`, `./persist/adapters`
- `./sync`, `./stream`, `./element`
- `./h`, `./html`, `./html/hydrate`, `./list`, `./batch`, `./diff`, `./i18n`, `./context`

Framework hooks live under `src/frameworks/{react,preact,remix}/` with thin `src/*-integration.ts` entry files. Optional peers: `react`, `preact`, `@remix-run/react`, `zod`.

## Commands

Verified against root `package.json` and `.github/workflows/ci.yml` / `bench.yml`.

| Task | Command |
| --- | --- |
| Lint | `pnpm lint` |
| Type-check | `pnpm type-check` |
| Build | `pnpm build` |
| Debug strip check | `pnpm check:debug-stripped` (after build) |
| Integration declaration files | `pnpm check:integration-dts` (after build) |
| Copy hygiene | `pnpm check:copy-hygiene` |
| Docs parity | `pnpm check:docs-parity` |
| GitHub-style install check | `pnpm check:github-install` |
| Fast tests | `pnpm test:fast` |
| Slow tests (memory-leak resilience) | `pnpm test:slow` |
| All tests | `pnpm test` |
| Coverage | `pnpm test:coverage` |
| Size limits | `pnpm size` (after build) |
| Measure all sizes and write them into the docs | `node scripts/sizes/write.mjs` (`--check` only lists what is out of date; needs `pnpm install` in `docs/` too) |
| Benchmarks | `pnpm bench` (or `pnpm bench:runtime` / `pnpm bench:size`) |
| Compare behaviour with `main` using random programs | `pnpm fuzz` (see `scripts/fuzz/README.md`) |
| Formal checks | `node formal/protocols/checkers/all.mjs --self-test` (after build, needs Java, see [formal/protocols](./formal/protocols/README.md)) |
| Places that name an older version | `node scripts/after-release.mjs` |
| Docs build | `pnpm docs:build` |
| Docs dev | `pnpm docs:dev` |
| Changeset | `pnpm changeset` |

Quiet variants: `pnpm test:fast:quiet`, `pnpm test:slow:quiet`.

Before opening or updating a PR that touches library code, run locally when you can:

```bash
pnpm lint
pnpm type-check
pnpm build
pnpm check:debug-stripped
pnpm check:github-install
pnpm test:fast
pnpm test:slow
pnpm size
```

For docs changes, also run `pnpm docs:build`.

CI (`.github/workflows/ci.yml`) runs lint, type-check, build, debug-strip check, GitHub-style install check, size, fast tests, a blocking changeset check on PRs, independent slow tests, and a docs build job. Benchmarks are manual (`workflow_dispatch` in `bench.yml`).

`pnpm install` / `prepare` rebuilds `dist/` when published entries are missing (GitHub/git installs). Prefer `pnpm build` yourself before size checks and tests that import `dist`.

## Bundle size

CI enforces gzip budgets in `.size-limit.json`. Boundaries Clay set:

| Entry | CI limit |
| --- | --- |
| gzipped `{ store }` from the main entry | **5 kB** |
| `jods/element` | **2.1 kB** |
| `jods/list` | **600 B** |
| `jods/i18n` | **1 kB** |

Do not type a size into the docs. `node scripts/sizes/write.mjs` measures all of them, writes `bench/sizes.json`, and updates the Markdown pages by the rules in `scripts/sizes/pages.mjs`. Components and scripts read the JSON file. After a merge conflict in a size, take either side and run it again.

**Bundle size should not keep growing.** Report size (and delta vs the PR base) when you touch a measured entry. Do not raise a configured limit only to make a check pass unless the maintainer has agreed. Growth under the limit should still be called out.

## Conventions (summary)

Full detail: [CONTRIBUTING.md](./CONTRIBUTING.md). Keep this summary aligned with that file.

### Issues and duplicates

- Search existing issues before filing a new one.
- Link PRs to issues (`Closes #N` or `Part of #N`).

### Pull requests

- **One PR per concern.**
- Related work forms a **linear stack**: each PR’s base is the branch of the PR below it; the description says `Stacked on #N` and the intended merge order.
- **No duplicate fixes on different bases.** Land a fix once and rebase other work onto it.
- Follow-ups to a **merged** PR: new PR from current `main`. Do not push more commits onto a merged PR’s branch.
- Use `.github/pull_request_template.md`. Include what/why, linked issue, stacking, test results, bundle size for touched entries, docs and changeset status.

### Core rule: notifications

- Every subscriber runs for every write, and the first error is thrown after that. Any new write path in `src/core/` or `src/batch/` must keep this: write the signals inside `holdReaders()`, then call `announce()`.
- `src/__tests__/core/store/missed-notify.test.ts` checks it for each kind of write and reader.

### Testing

- Prefer **behavior** tests over matching source text or minified bundles.
- Bug fixes need **regression tests**; new behavior needs tests for the new scenarios.
- When asserting built output, import and run code from `dist` rather than string-matching the bundle.
- Type tests should import from the entry points the change actually affects.

### Docs and changesets

- In examples, name a history after its store: `const counterHistory = history(counter)`. For `counterStore` or `appState`, leave out `Store` or `State`. A small button changes the store directly (`counter.count++`); give a change a function only when it has several steps or several callers.
- Changeset **required** when published behavior, API, types, or published package output change (`pnpm changeset`).
- Changeset **optional** for docs-only, CI-only, test-only, and internal chore changes.
- If public behavior/APIs change, update Docusaurus under `docs/` (and README if needed) in the same PR.
- Docs should describe behavior that will be on `main` after the intended merge order.

### Questions you still had

If you built something with jods, end your report with "Questions I still had" about jods, in everyday words. Whoever may comment on GitHub adds them to [#426](https://github.com/clamstew/jods/issues/426); a question that comes up twice gets an entry in `docs/docs/faq.md`.

### Agent limits

- Do not merge PRs or change repo settings unless Clay asks.
- Do not add paid services or alter size limits / CI gates without maintainer agreement.
- Do not push to other open PRs’ branches to “fix” overlap; stack or rebase instead.

## Before a release

When `src/` changed, compare the speed with the version on npm **before** you publish. Build the new version, and run `bench/store.mjs` for both, taking turns, at least 20 times each. Look at the middle value and at the best round. If a test is more than 10% slower in both, find out why first. Version 4.7.0 went out without this, with a slower `json()` (#478).

## After a release

A new version is not done when it is on npm. Go through this list, with one pull request per topic.

**Every release**

1. **Install it.** Put the new version from npm in an empty folder and try what changed, in a real browser if it touches the page. Check that the Git tag and the GitHub release exist.
2. **Find old versions.** `node scripts/after-release.mjs` lists what still names an older one: the docs site, the examples, the quickstart, the benchmarks and the sizes.
3. **Update the sample apps**, the ones in `examples/` and any others you have access to. Update their lock files too, build them, and run their tests if they have any. If the release makes some of their code unnecessary, remove that code.
4. **Write the new sizes:** run `node scripts/sizes/write.mjs`. It updates the README, the homepage, [Bundle size](./docs/docs/bundle-size.md), the other pages with sizes and the MCP server. Then **read the docs once more** for what changed, in English, Spanish and French: the guide, the reference, and [Upgrading](./docs/docs/upgrading.md) if someone has to change their code.
5. **Tell the issues.** Comment on each one the release fixes, with the version. Leave closing to the maintainer.

**When `src/` changed**

6. **Run the formal checks** on the released commit: `node formal/protocols/checkers/all.mjs --self-test`. It needs Java and `tla2tools.jar`; the [README](./formal/protocols/README.md) says where to get it. CI runs them on pull requests that touch `src/`, not on `main`. If `sync` or `persist` got a new rule, the model needs it too: change `formal/protocols/checkers/today.mjs`, and add a row for it in `run.mjs`. The older models in `formal/tla` describe 3.4.0, so they say nothing about a new version.
7. **Compare with the version before.** `pnpm fuzz 60 v4.1.1`, with the tag of that version, runs random programs on both and stops at the first difference. That should be one you meant. It covers the store, not `persist`, `sync`, `html` or the framework hooks.

**For each minor and major release, and when speed or size changed**

8. **Run the benchmarks** with nothing else running, several times, and compare with the version before. Write the numbers in [Benchmarks](./docs/docs/benchmarks.md) in all three languages, with the version and the date, also where jods got slower or loses.

## Feature work checklist

When adding a feature:

1. Implement under `src/` (core or the right submodule); export from the correct public entry; keep types complete.
2. Add/adjust tests under `src/__tests__/`.
3. Update README and/or `docs/docs/` as needed; add an `examples/` file when it helps.
4. Update framework integrations under `src/frameworks/` when the feature is framework-facing.
5. Add a changeset when the published package changes.
6. Watch bundle size, especially `{ store }` and `jods/element`.

Keep implementations small, composable, and zero-dependency at the core. ESM and CJS builds must both include new public APIs.

Cursor-specific feature notes: `.cursor/rules/jods-feature-implementation.mdc` (defers to this file for repo-wide guidance).
