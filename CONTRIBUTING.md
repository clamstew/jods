# Contributing to jods

Thank you for your interest in contributing to jods! This document covers how to open pull requests, what CI expects, and how reviews are handled. For the goals of the project, read [CONSTITUTION.md](./CONSTITUTION.md).

## Code of Conduct

By participating in this project, you agree to maintain a respectful and inclusive environment for everyone.

## How to contribute

We welcome:

- [Reporting a bug](https://github.com/clamstew/jods/issues/new?template=bug_report.yml)
- [Discussing the current state of the code](https://github.com/clamstew/jods/issues/new?template=question_discussion.yml)
- [Submitting a fix](https://github.com/clamstew/jods/compare)
- [Proposing new features](https://github.com/clamstew/jods/issues/new?template=feature_request.yml)
- Or pick a form from [/issues/new/choose](https://github.com/clamstew/jods/issues/new/choose)

We use GitHub to host code, track issues and feature requests, and accept pull requests. The maintainer merges pull requests.

### Reporting bugs

If you find a bug, please create an issue with:

1. A clear title and description
2. Steps to reproduce the bug
3. Expected behavior
4. Actual behavior
5. Any relevant information about your environment

### Suggesting enhancements

Please create an issue with:

1. A clear title and description
2. As much detail as possible about the proposed enhancement
3. Any relevant examples or use cases

## Pull requests

### Scope and stacking

1. **One pull request per concern**, linked to its issue (`Closes #N` or `Part of #N`).
2. Related pull requests form a **linear stack**: each PR’s base is the branch of the PR below it, and the description says `Stacked on #N` with the intended merge order.
3. **No duplicate fixes on different bases.** Land a fix once (usually on `main` or the bottom of a stack) and rebase other work onto it, unless there is a clear reason to port the same change elsewhere.
4. Follow-ups to a **merged** pull request go in a **new pull request from current `main`**. Do not push more commits to a merged PR’s branch.

### What to include

Use the pull request template. In particular, state:

- What changed and why
- The linked issue
- Stacking (`Stacked on #N`) when applicable
- Test results (including slow memory-leak tests when relevant)
- Bundle size for entries you touched (especially gzipped `{ store }`)
- Docs and changeset status

### Tests

- Prefer tests that check **behavior**, not source text or minified bundle contents.
- Bug fixes should add **regression tests** for the reported scenario and close variants.
- New behavior should add tests for the new scenarios.
- When asserting built output, import and run code from `dist` rather than matching strings in the bundle.
- Type tests should import from the entry points the change actually affects.

Before opening or updating a PR, run locally when you can:

```bash
pnpm lint
pnpm type-check
pnpm build
pnpm check:debug-stripped
pnpm test:fast
pnpm test:slow
pnpm size
```

Docs changes should also pass:

```bash
pnpm docs:build
```

### Core rule: notifications

Every subscriber runs for every write, and the first error is thrown after that. A new way to write to a store needs a row in `src/__tests__/core/store/missed-notify.test.ts`, which checks this for each kind of write and reader.

### Docs and changesets

1. **Changeset required** when published behavior, API, types, or published package output change:

   ```bash
   pnpm changeset
   ```

   Choose patch / minor / major and summarize the user-facing change. The description should match what the PR actually does.

2. **Changeset optional** (CI skips the requirement) for docs-only, CI-only, test-only, and internal chore changes.

3. If the PR changes public behavior or APIs, update the Docusaurus docs under `/docs` (and the README if affected) in the same PR.

4. Docs should describe the behavior that will be on `main` after the proposed merge order. Do not document unmerged behavior unless this PR is stacked on the PR that adds it (and the description states that).

### Bundle size

CI enforces gzipped size-limit budgets in `.size-limit.json`. Notable boundaries:

| Entry | CI limit |
| --- | --- |
| `{ store }` from the main entry | **2.53 kB** |
| `jods/element` | **2.33 kB** |

Other entry limits are unchanged. Report size (and the delta from the PR’s base) when your change touches a measured entry. Growth under the limit should still be called out; over the limit blocks the size check.

Do not raise a configured limit only to make a check pass unless the maintainer has agreed to a new boundary.

### Review expectations

- Reviews should name the **commit SHA** they reviewed.
- Separate **blocking** findings from **follow-ups**:
  - **Blocking:** reproduced behavior bugs or regressions; failing lint/type-check/build/tests; `{ store }` gzip over 5 kB; missing regression tests for the bug or scenario the PR introduces; missing changeset when required; docs that are wrong for the intended merge order; merge conflicts with the PR’s base.
  - **Follow-up:** wording polish that is not wrong; extra tests for unrelated cases; style and optional cleanup; size growth that stays under the CI limits (still flag the numbers).
- A finding with a **reproduction that shows wrong behavior** blocks merging, even if another review called it minor.
- After new commits, earlier reviews apply to an older SHA. Fix-only commits can get a focused re-check; behavior changes beyond the requested fixes need a fresh review of the new head.

## Releases (maintainers)

Releases are automated with [Changesets](https://github.com/changesets/changesets):

1. Merge PRs that include files under `.changeset/`.
2. The **Release** workflow (`.github/workflows/release.yml`) opens or updates a **Version Packages** PR.
3. Merging that PR runs the production build (`NODE_ENV=production` + `vite.strip-debug.js`), then `changeset publish` to npm, and creates a GitHub Release/tag.

Publishing uses **npm trusted publishing (OIDC)** when configured on npmjs.com for this repo’s `release.yml`. Optionally set an `NPM_TOKEN` repository secret as a fallback.

## Development setup

```bash
# Clone the repository
git clone https://github.com/clamstew/jods.git
cd jods

# Install dependencies
pnpm install

# Run tests
pnpm test
```

## License

By contributing to jods, you agree that your contributions will be licensed under the project’s [MIT License](/LICENSE).
