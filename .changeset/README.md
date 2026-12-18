# Changesets

Hello! This folder holds upcoming package releases for `jods`.

## Adding a changeset

When your PR changes published behavior, APIs, or docs that ship with the package, add a changeset:

```bash
pnpm changeset
```

Pick **patch**, **minor**, or **major**, then write a short summary of the user-facing change.

Docs-only, CI-only, test-only, or internal refactors that do not affect consumers can skip a changeset. CI fails the changeset check when published package code changes without one.

## Release flow

1. Merge feature PRs that include changeset files under `.changeset/`.
2. The `Release` GitHub Action opens or updates a **Version Packages** PR that bumps `package.json`, updates `CHANGELOG.md`, and removes consumed changesets.
3. Merging that Version Packages PR publishes to npm, creates a git tag, and opens a GitHub Release.

See [CONTRIBUTING.md](../CONTRIBUTING.md) and the maintainer notes in the Version Packages PR description for one-time npm/GitHub setup.
